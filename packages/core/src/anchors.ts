import { z } from "zod/v4";

import { AnchorConfigSchema } from "./config.ts";
import type { AnchorConfig } from "./config.ts";
import { mergeCapturedLayout } from "./layout-merge.ts";
import { getCurrentLocation } from "./location.ts";
import { hashAnchorMonitors, matchMonitors } from "./monitors.ts";
import type { AnchorMonitor } from "./monitors.ts";
import {
  exists,
  getFilePath,
  list,
  load,
  remove,
  save,
  slugify,
} from "./storage.ts";
import { hashWindow, restoreAnchorWindows } from "./windows.ts";
import type { AnchorWindow } from "./windows.ts";

export { AnchorConfigSchema, type AnchorConfig } from "./config.ts";

const jsonCodec = <T extends z.core.$ZodType>(schema: T) =>
  z.codec(z.string(), schema, {
    decode: (jsonString, ctx) => {
      try {
        return JSON.parse(jsonString);
      } catch (error: unknown) {
        ctx.issues.push({
          code: "invalid_format",
          format: "json",
          input: jsonString,
          message: error instanceof Error ? error.message : String(error),
        });
        return z.NEVER;
      }
    },
    encode: (value) => JSON.stringify(value),
  });

export const AnchorConfigCodec = jsonCodec(AnchorConfigSchema);

export class Anchor {
  readonly #config: AnchorConfig;

  constructor(content?: string | Partial<AnchorConfig>) {
    if (typeof content === "string") {
      this.#config = AnchorConfigCodec.decode(content);
    } else {
      this.#config = AnchorConfigSchema.parse({
        location: content?.location,
        monitors: content?.monitors || [],
        name: content?.name || "",
        timestamp: content?.timestamp || new Date(),
        windows: content?.windows || [],
      });
    }

    if (!this.#config.name) {
      const timestamp = this.timestamp.toISOString().replaceAll(/[-:.]/g, "");
      this.#config.name = `${timestamp}_${this.monitorsHash}`;
    }
  }

  public static async load(id: string) {
    const content = await load(id);
    return new Anchor(content);
  }

  public static async getFilePath(id: string) {
    return getFilePath(id);
  }

  public get config() {
    return {
      id: this.id,
      location: this.location,
      monitors: this.monitors,
      name: this.name,
      timestamp: this.timestamp,
      windows: this.windows,
    };
  }

  public get id() {
    return slugify(this.name);
  }

  public get name() {
    return this.#config.name;
  }

  public set name(name: string) {
    this.#config.name = name;
  }

  public get timestamp() {
    return this.#config.timestamp;
  }

  public set timestamp(timestamp: Date) {
    this.#config.timestamp = timestamp;
  }

  public get location() {
    return this.#config.location;
  }

  public get monitors() {
    return this.#config.monitors;
  }

  public set monitors(monitors: AnchorMonitor[]) {
    this.#config.monitors = monitors;
  }

  public get monitorsHash() {
    return hashAnchorMonitors(this.monitors);
  }

  public matchesMonitors(monitors: AnchorMonitor[]) {
    return matchMonitors(this.monitors, monitors);
  }

  public get windows() {
    return this.#config.windows;
  }

  public set windows(windows: AnchorWindow[]) {
    this.#config.windows = windows;
  }

  public get windowsHashes() {
    return this.windows.map(hashWindow);
  }

  /** Merge a live capture into this anchor's windows and monitors. */
  public applyCapturedLayout(
    monitors: AnchorMonitor[],
    windows: AnchorWindow[]
  ): void {
    const merged = mergeCapturedLayout(
      { monitors: this.monitors, windows: this.windows },
      { monitors, windows }
    );
    this.monitors = merged.monitors;
    this.windows = merged.windows;
  }

  public async save() {
    this.#config.location = await getCurrentLocation();
    return save(this.id, this.toString());
  }

  #findSavedWindowIndex(snapshot: AnchorWindow) {
    return this.windows.findIndex(
      (window) =>
        window.id === snapshot.id &&
        window.appName === snapshot.appName &&
        window.title === snapshot.title &&
        hashWindow(window) === hashWindow(snapshot)
    );
  }

  public async saveWindow(
    currentWindow: AnchorWindow,
    monitor: AnchorMonitor,
    anchorWindow?: AnchorWindow
  ) {
    if (currentWindow.monitorId !== monitor.id) {
      throw new Error("The selected window's monitor was not found");
    }
    if (
      anchorWindow &&
      (anchorWindow.appName !== currentWindow.appName ||
        anchorWindow.title !== currentWindow.title)
    ) {
      throw new Error(
        "The selected current window does not match the saved window"
      );
    }
    const index = anchorWindow ? this.#findSavedWindowIndex(anchorWindow) : -1;
    if (anchorWindow && index === -1) {
      throw new Error(
        "The saved window changed. Refresh the anchor and try again"
      );
    }
    const windows = [...this.windows];
    if (index === -1) {
      windows.push(currentWindow);
    } else {
      windows[index] = currentWindow;
    }
    const monitorIndex = this.monitors.findIndex(
      (saved) => saved.id === monitor.id
    );
    const monitors = [...this.monitors];
    if (monitorIndex === -1) {
      monitors.push(monitor);
    } else {
      monitors[monitorIndex] = monitor;
    }
    this.windows = windows;
    this.monitors = monitors;
    this.timestamp = new Date();
    await save(this.id, this.toString());
  }

  public async removeWindow(snapshot: AnchorWindow) {
    const index = this.#findSavedWindowIndex(snapshot);
    if (index === -1) {
      throw new Error(
        "The saved window changed. Refresh the anchor and try again"
      );
    }

    const windows = this.windows.toSpliced(index, 1);
    const timestamp = new Date();
    const filePath = await getFilePath(this.name);
    await Bun.write(
      filePath,
      AnchorConfigCodec.encode({ ...this.config, windows, timestamp })
    );
    this.windows = windows;
    this.timestamp = timestamp;
  }

  public async rename(newName: string) {
    const name = newName.trim();
    if (!name) {
      throw new Error("Anchor name cannot be empty");
    }

    const nextId = slugify(name);
    if (!nextId) {
      throw new Error("Anchor name must contain letters or numbers");
    }

    const previousId = this.id;
    if (nextId !== previousId && (await exists(nextId))) {
      throw new Error(`An anchor named '${name}' already exists`);
    }

    this.name = name;
    await save(this.id, this.toString());

    if (previousId !== this.id) {
      await remove(previousId);
    }
  }

  public async restore(selection?: {
    anchorWindow: AnchorWindow;
    currentWindow: AnchorWindow;
  }) {
    let { windows } = this;
    if (selection) {
      const savedWindow =
        windows[this.#findSavedWindowIndex(selection.anchorWindow)];
      if (!savedWindow) {
        throw new Error(
          "The saved window changed. Refresh the anchor and try again"
        );
      }
      if (
        savedWindow.appName !== selection.currentWindow.appName ||
        savedWindow.title !== selection.currentWindow.title
      ) {
        throw new Error(
          "The selected current window does not match the saved window"
        );
      }
      windows = [savedWindow];
    }
    return restoreAnchorWindows(windows, {
      anchorName: this.name,
      savedMonitors: this.monitors,
      currentWindow: selection?.currentWindow,
    });
  }

  public static async remove(id: string) {
    return await remove(id);
  }

  public async remove() {
    return remove(this.id);
  }

  public validate() {
    return AnchorConfigSchema.parse(this.config);
  }

  public toString() {
    return AnchorConfigCodec.encode({
      location: this.location,
      monitors: this.monitors,
      name: this.name,
      timestamp: this.timestamp,
      windows: this.windows,
    });
  }
}

/**
 * Lists all available anchors, optionally filtered by monitor hash
 * @param filter - Optional filter criteria
 * @returns Array of anchors
 */
export async function getAnchors(filter?: {
  monitors?: AnchorMonitor[];
  windows?: AnchorWindow[];
  name?: string;
}): Promise<Anchor[]> {
  const contents = await list();
  const anchors: Anchor[] = [];

  for (const content of contents) {
    const anchor = new Anchor(content);
    anchors.push(anchor);
  }

  const windowsHashes = filter?.windows
    ? filter.windows.map(hashWindow)
    : undefined;

  if (filter) {
    return anchors.filter((anchor) => {
      if (filter.name && filter.name !== anchor.name) {
        return false;
      }

      if (filter.monitors && !anchor.matchesMonitors(filter.monitors)) {
        return false;
      }

      if (windowsHashes) {
        // Check if all windows in the filter match the windows in the layout
        const allWindowsMatch = windowsHashes.every((hash) =>
          anchor.windowsHashes.includes(hash)
        );
        if (!allWindowsMatch) {
          // Check if all windows in the layout match the windows in the filter
          const allLayoutWindowsMatch = anchor.windowsHashes.every((hash) =>
            windowsHashes.includes(hash)
          );
          if (!allLayoutWindowsMatch) {
            return false;
          }
        }
      }

      return true;
    });
  }

  // Sort by timestamp (newest first)
  return anchors;
}

/**
 * Gets a layout anchor by name
 * @param name - The name of the layout anchor to get
 * @returns The layout anchor
 */
export async function getAnchor(name: string) {
  return await Anchor.load(name);
}
