import * as fs from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";

import { AnchorConfigSchema } from "./config.ts";
import type { AnchorConfig } from "./config.ts";

/**
 * Gets the directory path where layouts are stored
 */
function getAnchorsDirectory(): string {
  return path.join(os.homedir(), ".anchor", "anchors");
}

function hasUnsafePathChars(segment: string): boolean {
  return (
    segment === "." ||
    segment === ".." ||
    segment.includes("/") ||
    segment.includes("\\") ||
    segment.includes("\0")
  );
}

function isSafePathSegment(segment: string): boolean {
  return segment.trim().length > 0 && !hasUnsafePathChars(segment);
}

function assertWithinAnchorsDirectory(
  anchorsDir: string,
  filePath: string
): string {
  const resolvedDir = path.resolve(anchorsDir);
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(`${resolvedDir}${path.sep}`)) {
    throw new Error("Invalid anchor path outside storage directory");
  }
  return resolvedPath;
}

/**
 * Ensures the anchors directory exists
 */
async function ensureAnchorsDirectory(): Promise<void> {
  const anchorsDir = getAnchorsDirectory();
  await fs.mkdir(anchorsDir, { mode: 0o700, recursive: true });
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
  if (hasUnsafePathChars(id)) {
    throw new Error(`Invalid anchor id '${id}'`);
  }

  const slug = slugify(id);
  if (!slug) {
    throw new Error(
      `Invalid anchor id '${id}': must contain letters or numbers`
    );
  }

  const anchorsDir = getAnchorsDirectory();
  return assertWithinAnchorsDirectory(
    anchorsDir,
    path.join(anchorsDir, `${slug}.json`)
  );
}

async function findAnchorPath(id: string): Promise<string | null> {
  if (!isSafePathSegment(id)) {
    throw new Error(`Invalid anchor id '${id}'`);
  }

  const anchorsDir = getAnchorsDirectory();
  const resolvedDir = path.resolve(anchorsDir);
  const candidateNames = new Set<string>();
  const slug = slugify(id);
  if (slug && isSafePathSegment(slug)) {
    candidateNames.add(`${slug}.json`);
  }
  candidateNames.add(`${id}.json`);

  const candidates: string[] = [];
  for (const fileName of candidateNames) {
    const resolved = path.resolve(anchorsDir, fileName);
    if (resolved.startsWith(`${resolvedDir}${path.sep}`)) {
      candidates.push(resolved);
    }
  }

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
 * @param anchor - The anchor to save
 */
export async function save(id: string, content: string): Promise<void> {
  const filePath = getAnchorPath(id);
  await ensureAnchorsDirectory();

  try {
    await Bun.write(filePath, content);
    if (typeof fs.chmod === "function") {
      try {
        await fs.chmod(filePath, 0o600);
      } catch {
        // Ignore chmod failures on unsupported filesystems or mocked fs modules
      }
    }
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
 * @param name - The name of the layout to load
 * @returns The anchor
 * @throws {Error} If the layout does not exist or is invalid
 */
export async function load(id: string) {
  const filePath = await getFilePath(id);
  return await Bun.file(filePath).json();
}

/**
 * Removes an anchor from disk
 * @param id - The id of the anchor to remove
 * @throws {Error} If the layout does not exist
 */
export async function remove(id: string) {
  const filePath = await getFilePath(id);
  await Bun.file(filePath).delete();
}
