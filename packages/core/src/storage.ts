import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { type AnchorConfig, AnchorConfigSchema } from "./anchors";

/**
 * Gets the directory path where layout are stored
 */
function getLayoutsDirectory(): string {
  return path.join(os.homedir(), ".anchor", "anchors");
}

/**
 * Ensures the layouts directory exists
 */
async function ensureLayoutsDirectory(): Promise<void> {
  const layoutsDir = getLayoutsDirectory();
  await fs.mkdir(layoutsDir, { recursive: true });
}

/**
 * Gets the file path for a layout by name
 */
function getLayoutPath(name: string): string {
  const layoutsDir = getLayoutsDirectory();
  return path.join(layoutsDir, `${name}.json`);
}

/**
 * Saves a layout to disk
 * @param layout The layout to save
 */
export async function save(name: string, content: string): Promise<void> {
  await ensureLayoutsDirectory();

  const filePath = getLayoutPath(name);
  console.log("saving anchor to", filePath);

  try {
    await Bun.write(filePath, content);
  } catch (error) {
    console.error("error saving anchor", error);
    throw error;
  }
}

/**
 * Lists all saved layouts
 * @returns The layout files
 */
export async function list() {
  await ensureLayoutsDirectory();

  const layoutsDir = getLayoutsDirectory();
  const glob = new Bun.Glob("*.json");
  const anchors: AnchorConfig[] = [];

  for await (const filePath of glob.scan({ cwd: layoutsDir, absolute: true })) {
    const file = Bun.file(filePath);

    try {
      const content = await file.json();
      anchors.push(AnchorConfigSchema.parse(content));
    } catch (error) {
      console.warn(`Skipping invalid anchor file: ${filePath}`, error);
    }
  }

  return anchors.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

/**
 * Loads a layout from disk by name
 * @param name The name of the layout to load
 * @returns The layout
 * @throws Error if the layout does not exist or is invalid
 */
export async function load(name: string) {
  const filePath = getLayoutPath(name);

  // Check if file exists
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    throw new Error(`Anchor '${name}' not found`);
  }

  // Read the JSON file content
  return await file.json();
}

/**
 * Removes a layout from disk
 * @param name The name of the layout to remove
 * @throws Error if the layout does not exist
 */
export async function remove(name: string) {
  const filePath = getLayoutPath(name);

  // Check if file exists
  const file = Bun.file(filePath);
  if (!(await file.exists())) {
    throw new Error(`Anchor '${name}' not found`);
  }

  await file.delete();
}
