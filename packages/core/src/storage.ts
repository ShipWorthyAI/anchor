import * as fs from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";

import { AnchorConfigSchema } from "./config.ts";
import type { AnchorConfig } from "./config.ts";

/**
 * Gets the directory path where layout are stored
 */
function getAnchorsDirectory(): string {
  return path.join(os.homedir(), ".anchor", "anchors");
}

/**
 * Ensures the anchors directory exists
 */
async function ensureAnchorsDirectory(): Promise<void> {
  const anchorsDir = getAnchorsDirectory();
  await fs.mkdir(anchorsDir, { recursive: true });
}

export function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replaceAll(/\s+/g, "-")
    .replaceAll(/[^a-z0-9-]/g, "");
}

/**
 * Gets the file path for an anchor by id
 */
function getAnchorPath(id: string): string {
  const anchorsDir = getAnchorsDirectory();
  return path.join(anchorsDir, `${slugify(id)}.json`);
}

async function findAnchorPath(id: string): Promise<string | null> {
  const anchorsDir = getAnchorsDirectory();
  const candidates = [
    ...new Set([
      path.join(anchorsDir, `${slugify(id)}.json`),
      path.join(anchorsDir, `${id}.json`),
    ]),
  ];

  const matches = await Promise.all(
    candidates.map(async (filePath) =>
      (await Bun.file(filePath).exists()) ? filePath : null
    )
  );

  return matches.find((filePath) => filePath !== null) ?? null;
}

export async function exists(id: string): Promise<boolean> {
  return (await findAnchorPath(id)) !== null;
}

export async function getFilePath(id: string): Promise<string> {
  const filePath = await findAnchorPath(id);
  if (!filePath) {
    throw new Error(`Anchor '${id}' not found`);
  }
  return filePath;
}

/**
 * Saves an anchor to disk
 * @param anchor The anchor to save
 */
export async function save(id: string, content: string): Promise<void> {
  await ensureAnchorsDirectory();

  const filePath = getAnchorPath(id);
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
  await ensureAnchorsDirectory();

  const anchorsDir = getAnchorsDirectory();
  const glob = new Bun.Glob("*.json");
  const anchors: AnchorConfig[] = [];

  for await (const filePath of glob.scan({ absolute: true, cwd: anchorsDir })) {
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
 * Loads an anchor from disk by name
 * @param name The name of the layout to load
 * @returns The anchor
 * @throws {Error} If the layout does not exist or is invalid
 */
export async function load(id: string) {
  const filePath = await getFilePath(id);
  return await Bun.file(filePath).json();
}

/**
 * Removes an anchor from disk
 * @param id The id of the anchor to remove
 * @throws {Error} If the layout does not exist
 */
export async function remove(id: string) {
  const filePath = await getFilePath(id);
  await Bun.file(filePath).delete();
}
