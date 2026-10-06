import { appendFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

export async function writeRestoreLog(
  entry: Record<string, unknown>
): Promise<void> {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...entry,
  });
  console.info("[anchor:restore]", line);
  try {
    const directory = path.join(homedir(), ".anchor", "logs");
    await mkdir(directory, { recursive: true });
    await appendFile(path.join(directory, "restore.jsonl"), `${line}\n`);
  } catch (error) {
    console.warn("[anchor:restore] Unable to write restore log", error);
  }
}
