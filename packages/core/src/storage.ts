import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { z } from "zod/v4";
import { hashMonitorAnchors, MonitorAnchorSchema } from "./monitors.ts";
import type { LayoutAnchor, MonitorAnchor } from "./types.ts";
import { generateLayoutName } from "./utils.ts";
import { WindowAnchorSchema } from "./windows.ts";

// Zod schemas mirroring the data models

// Internal schema for JSON serialization (with timestamp as string)
const LayoutAnchorSchema = z.object({
  name: z.string(),
  timestamp: z.string(),
  monitors: z.array(MonitorAnchorSchema),
  windows: z.array(WindowAnchorSchema),
});

type LayoutAnchorJSON = z.infer<typeof LayoutAnchorSchema>;

/**
 * Gets the directory path where layout states are stored
 */
function getStatesDirectory(): string {
  return path.join(os.homedir(), ".anchor", "states");
}

/**
 * Ensures the states directory exists
 */
async function ensureStatesDirectory(): Promise<void> {
  const statesDir = getStatesDirectory();
  await fs.mkdir(statesDir, { recursive: true });
}

/**
 * Converts a LayoutAnchor to JSON-serializable format
 */
function serializeLayout(layout: LayoutAnchor): LayoutAnchorJSON {
  return {
    ...layout,
    timestamp: layout.timestamp.toISOString(),
  };
}

/**
 * Converts JSON data back to LayoutAnchor format
 */
function deserializeLayout(json: LayoutAnchorJSON): LayoutAnchor {
  return {
    ...json,
    timestamp: new Date(json.timestamp),
  };
}

/**
 * Gets the file path for a state by name
 */
function getStatePath(name: string): string {
  const statesDir = getStatesDirectory();
  return path.join(statesDir, `${name}.json`);
}

/**
 * Saves a layout state to disk
 * @param layout The layout state to save
 */
export async function save(layout: LayoutAnchor): Promise<void> {
  await ensureStatesDirectory();

  // Use the layout's name, or generate one if not provided
  const name = layout.name || generateLayoutName(layout);
  const layoutToSave = { ...layout, name };

  // Convert to JSON format and validate
  const jsonData = serializeLayout(layoutToSave);
  const validatedData = LayoutAnchorSchema.parse(jsonData);

  // Write to file
  const filePath = getStatePath(name);
  await Bun.write(filePath, JSON.stringify(validatedData, null, 2));
}

/**
 * Loads a layout state from disk by name
 * @param name The name of the layout state to load
 * @returns The layout state
 * @throws Error if the state doesn't exist or is invalid
 */
export async function load(name: string): Promise<LayoutAnchor> {
  const filePath = getStatePath(name);

  // Check if file exists
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    throw new Error(`Layout state '${name}' not found`);
  }

  // Read and validate the JSON data
  const jsonData = await file.json();
  const validatedData = LayoutAnchorSchema.parse(jsonData);

  // Convert back to LayoutAnchor format
  return deserializeLayout(validatedData);
}

/**
 * Lists all available layout states, optionally filtered by monitor hash
 * @param filter Optional filter criteria
 * @returns Array of layout states
 */
export async function list(filter?: {
  monitors?: MonitorAnchor[];
  name?: string;
}): Promise<LayoutAnchor[]> {
  await ensureStatesDirectory();

  const statesDir = getStatesDirectory();
  const files = await fs.readdir(statesDir);
  const monitorsHash = filter?.monitors
    ? hashMonitorAnchors(filter.monitors)
    : undefined;

  // Filter for .json files
  const jsonFiles = files.filter((file) => path.extname(file) === ".json");

  const layouts: LayoutAnchor[] = [];

  for (const file of jsonFiles) {
    try {
      const filePath = path.join(statesDir, file);
      const bunFile = Bun.file(filePath);
      const jsonData = await bunFile.json();
      const validatedData = LayoutAnchorSchema.parse(jsonData);
      const layout = deserializeLayout(validatedData);
      const layoutHash = hashMonitorAnchors(layout.monitors);

      // Apply filter if specified
      if (monitorsHash && layoutHash !== monitorsHash) {
        continue;
      }

      if (filter?.name && layout.name !== filter.name) {
        continue;
      }

      layouts.push(layout);
    } catch (error) {
      // Skip invalid files, but could log a warning
      console.warn(`Skipping invalid layout file: ${file}`, error);
    }
  }

  // Sort by timestamp (newest first)
  return layouts.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

/**
 * Removes a layout state from disk
 * @param name The name of the layout state to remove
 * @throws Error if the state doesn't exist
 */
export async function remove(name: string): Promise<void> {
  const filePath = getStatePath(name);

  // Check if file exists
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    throw new Error(`Layout state '${name}' not found`);
  }

  // Remove the file
  await fs.unlink(filePath);
}
