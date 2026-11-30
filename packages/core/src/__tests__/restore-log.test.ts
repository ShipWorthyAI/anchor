import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";

import { writeRestoreLog } from "../restore-log.ts";

const FIVE_MEGABYTES = 5 * 1024 * 1024;

describe("writeRestoreLog", () => {
  let tempHome = "";
  let homedirSpy: ReturnType<typeof spyOn>;
  let consoleInfoSpy: ReturnType<typeof spyOn>;
  const originalDisable = process.env.ANCHOR_DISABLE_RESTORE_LOG;
  const originalDebug = process.env.ANCHOR_DEBUG_RESTORE;

  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), "anchor-restore-log-"));
    homedirSpy = spyOn(os, "homedir").mockReturnValue(tempHome);
    consoleInfoSpy = spyOn(console, "info").mockImplementation(() => {});
    delete process.env.ANCHOR_DISABLE_RESTORE_LOG;
    delete process.env.ANCHOR_DEBUG_RESTORE;
  });

  afterEach(async () => {
    homedirSpy.mockRestore();
    consoleInfoSpy.mockRestore();
    if (originalDisable === undefined) {
      delete process.env.ANCHOR_DISABLE_RESTORE_LOG;
    } else {
      process.env.ANCHOR_DISABLE_RESTORE_LOG = originalDisable;
    }
    if (originalDebug === undefined) {
      delete process.env.ANCHOR_DEBUG_RESTORE;
    } else {
      process.env.ANCHOR_DEBUG_RESTORE = originalDebug;
    }
    if (tempHome) {
      await fs.rm(tempHome, { force: true, recursive: true });
    }
  });

  it("writes JSONL with restricted permissions and stays quiet on console by default", async () => {
    await writeRestoreLog({ event: "restore.start", anchorName: "desk" });

    const logDir = path.join(tempHome, ".anchor", "logs");
    const logPath = path.join(logDir, "restore.jsonl");
    const content = await fs.readFile(logPath, "utf-8");
    const parsed = JSON.parse(content.trim()) as Record<string, unknown>;

    expect(parsed.event).toBe("restore.start");
    expect(parsed.anchorName).toBe("desk");
    expect(typeof parsed.timestamp).toBe("string");
    expect(consoleInfoSpy).not.toHaveBeenCalled();

    const dirStat = await fs.stat(logDir);
    const fileStat = await fs.stat(logPath);
    expect(dirStat.mode % 0o1000).toBe(0o700);
    expect(fileStat.mode % 0o1000).toBe(0o600);
  });

  it.each(["1", "true"])(
    "emits console.info when ANCHOR_DEBUG_RESTORE=%s",
    async (debugValue) => {
      process.env.ANCHOR_DEBUG_RESTORE = debugValue;

      await writeRestoreLog({ event: "restore.debug" });

      expect(consoleInfoSpy).toHaveBeenCalledTimes(1);
      expect(consoleInfoSpy.mock.calls[0]?.[0]).toBe("[anchor:restore]");
      const logged = JSON.parse(
        String(consoleInfoSpy.mock.calls[0]?.[1])
      ) as Record<string, unknown>;
      expect(logged.event).toBe("restore.debug");
    }
  );

  it.each(["1", "true"])(
    "skips disk and console output when ANCHOR_DISABLE_RESTORE_LOG=%s",
    async (disableValue) => {
      process.env.ANCHOR_DISABLE_RESTORE_LOG = disableValue;
      process.env.ANCHOR_DEBUG_RESTORE = "1";

      await writeRestoreLog({ event: "restore.skipped" });

      expect(consoleInfoSpy).not.toHaveBeenCalled();
      const logDir = path.join(tempHome, ".anchor", "logs");
      await Promise.resolve(expect(fs.stat(logDir)).rejects.toThrow());
    }
  );

  it("rotates restore.jsonl to restore.jsonl.1 once it reaches 5 MB", async () => {
    const logDir = path.join(tempHome, ".anchor", "logs");
    const logPath = path.join(logDir, "restore.jsonl");
    const rotatedPath = `${logPath}.1`;
    await fs.mkdir(logDir, { mode: 0o700, recursive: true });
    await fs.writeFile(logPath, "x".repeat(FIVE_MEGABYTES), { mode: 0o600 });

    await writeRestoreLog({ event: "restore.after-rotation" });

    const rotatedStat = await fs.stat(rotatedPath);
    expect(rotatedStat.size).toBe(FIVE_MEGABYTES);

    const freshContent = await fs.readFile(logPath, "utf-8");
    const lines = freshContent.trim().split("\n");
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]!) as Record<string, unknown>;
    expect(entry.event).toBe("restore.after-rotation");

    const freshStat = await fs.stat(logPath);
    expect(freshStat.mode % 0o1000).toBe(0o600);
  });

  it("appends without rotating when restore.jsonl is below 5 MB", async () => {
    await writeRestoreLog({ event: "restore.first" });
    await writeRestoreLog({ event: "restore.second" });

    const logDir = path.join(tempHome, ".anchor", "logs");
    const logPath = path.join(logDir, "restore.jsonl");
    const content = await fs.readFile(logPath, "utf-8");
    const lines = content.trim().split("\n");
    expect(lines).toHaveLength(2);
    await Promise.resolve(expect(fs.stat(`${logPath}.1`)).rejects.toThrow());
  });
});
