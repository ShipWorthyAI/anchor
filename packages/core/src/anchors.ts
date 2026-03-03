import { z } from "zod/v4";
import {
  type AnchorMonitor,
  AnchorMonitorSchema,
  hashAnchorMonitors,
} from "./monitors.ts";
import { list, load, remove, save, slugify } from "./storage.ts";
import {
  type AnchorWindow,
  AnchorWindowSchema,
  hashWindow,
  restoreAnchorWindows,
} from "./windows.ts";

export const AnchorConfigSchema = z.object({
  name: z.string(),
  timestamp: z.coerce.date(),
  monitors: z.array(AnchorMonitorSchema),
  windows: z.array(AnchorWindowSchema),
});

const jsonCodec = <T extends z.core.$ZodType>(schema: T) =>
  z.codec(z.string(), schema, {
    decode: (jsonString, ctx) => {
      try {
        return JSON.parse(jsonString);
      } catch (err: unknown) {
        ctx.issues.push({
          code: "invalid_format",
          format: "json",
          input: jsonString,
          message: err instanceof Error ? err.message : String(err),
        });
        return z.NEVER;
      }
    },
    encode: (value) => JSON.stringify(value),
  });

export const AnchorConfigCodec = jsonCodec(AnchorConfigSchema);
export type AnchorConfig = z.infer<typeof AnchorConfigSchema>;

/**
 * Lists all available anchors, optionally filtered by monitor hash
 * @param filter Optional filter criteria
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

  const monitorsHash = filter?.monitors
    ? hashAnchorMonitors(filter.monitors)
    : undefined;

  const windowsHashes = filter?.windows
    ? filter.windows.map(hashWindow)
    : undefined;

  if (filter) {
    return anchors.filter((anchor) => {
      if (filter.name && filter.name !== anchor.name) {
        return false;
      }

      if (monitorsHash && monitorsHash !== anchor.monitorsHash) {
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
 * @param name The name of the layout anchor to get
 * @returns The layout anchor
 */
export async function getAnchor(name: string) {
  return Anchor.load(name);
}

export class Anchor {
  #config: AnchorConfig;

  constructor(content?: string | Partial<AnchorConfig>) {
    if (typeof content === "string") {
      this.#config = AnchorConfigCodec.decode(content);
    } else {
      this.#config = AnchorConfigSchema.parse({
        name: content?.name || "",
        timestamp: content?.timestamp || new Date(),
        monitors: content?.monitors || [],
        windows: content?.windows || [],
      });
    }

    if (!this.#config.name) {
      const timestamp = this.timestamp
        .toISOString()
        .split("T")[0]!
        .replace(/-/g, "");
      this.#config.name = `${timestamp}_${this.monitorsHash}`;
    }
  }

  public static async load(id: string) {
    const content = await load(id);
    return new Anchor(content);
  }

  public get config() {
    return {
      id: this.id,
      name: this.name,
      timestamp: this.timestamp,
      monitors: this.monitors,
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

  public get monitors() {
    return this.#config.monitors;
  }

  public set monitors(monitors: AnchorMonitor[]) {
    this.#config.monitors = monitors;
  }

  public get monitorsHash() {
    return hashAnchorMonitors(this.monitors);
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

  public save() {
    return save(this.id, this.toString());
  }

  public restore() {
    return restoreAnchorWindows(this.windows);
  }

  public static async remove(id: string) {
    return remove(id);
  }

  public remove() {
    return remove(this.id);
  }

  public validate() {
    return AnchorConfigSchema.parse(this.config);
  }

  public toString() {
    return AnchorConfigCodec.encode({
      name: this.name,
      timestamp: this.timestamp,
      monitors: this.monitors,
      windows: this.windows,
    });
  }
}
