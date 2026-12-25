import * as fs from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";

const MAX_RESTORE_LOG_BYTES = 5 * 1024 * 1024;

function isEnvEnabled(value: string | undefined): boolean {
  return value === "1" || value === "true";
}

export async function writeRestoreLog(
  entry: Record<string, unknown>
): Promise<void> {
  if (isEnvEnabled(process.env.ANCHOR_DISABLE_RESTORE_LOG)) {
    return;
  }

  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...entry,
  });

  if (isEnvEnabled(process.env.ANCHOR_DEBUG_RESTORE)) {
    console.info("[anchor:restore]", line);
  }

  try {
    const directory = path.join(os.homedir(), ".anchor", "logs");
    const logPath = path.join(directory, "restore.jsonl");
    await fs.mkdir(directory, { mode: 0o700, recursive: true });

    try {
      const info = await fs.stat(logPath);
      if (info.size >= MAX_RESTORE_LOG_BYTES) {
        await fs.rename(logPath, `${logPath}.1`);
      }
    } catch (error) {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      )) {
        throw error;
      }
    }

    await fs.appendFile(logPath, `${line}\n`, { mode: 0o600 });
  } catch (error) {
    console.warn("[anchor:restore] Unable to write restore log", error);
  }
}
