import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { call } from "@orpc/server";
import { Anchor } from "@shipworthy/anchor";

import { router } from "../src/backend/router";

const getFilePath = spyOn(Anchor, "getFilePath");
const originalPath = process.env.PATH;
let tempDir: string | undefined;

afterEach(() => {
  getFilePath.mockReset();
  process.env.PATH = originalPath;
  if (tempDir) {
    rmSync(tempDir, { force: true, recursive: true });
    tempDir = undefined;
  }
});

afterAll(() => {
  getFilePath.mockRestore();
});

function stubOpenCommand() {
  tempDir = mkdtempSync(path.join(tmpdir(), "anchor-reveal-test-"));
  const outputPath = path.join(tempDir, "open-args.txt");
  const stubPath = path.join(tempDir, "open");
  writeFileSync(stubPath, `#!/bin/sh\nprintf '%s\\n' "$@" > "${outputPath}"\n`);
  chmodSync(stubPath, 0o755);
  process.env.PATH = `${tempDir}:${originalPath ?? ""}`;
  return outputPath;
}

test("router exposes revealInFinder instead of openInCursor", () => {
  expect("revealInFinder" in router.anchors).toBe(true);
  expect("openInCursor" in router.anchors).toBe(false);
});

test("revealInFinder invokes open -R with the anchor file path", async () => {
  const outputPath = stubOpenCommand();
  const anchorPath = "/tmp/anchors/Home Desk.json";
  getFilePath.mockResolvedValueOnce(anchorPath);

  const result = await call(router.anchors.revealInFinder, {
    name: "Home Desk",
  });

  expect(result).toEqual({ success: true });
  expect(getFilePath).toHaveBeenCalledWith("Home Desk");
  expect(readFileSync(outputPath, "utf-8")).toBe(`-R\n${anchorPath}\n`);
});

test("revealInFinder rejects without invoking open when anchor lookup fails", async () => {
  const outputPath = stubOpenCommand();
  getFilePath.mockRejectedValueOnce(new Error("Anchor not found"));

  let thrown: unknown;
  try {
    await call(router.anchors.revealInFinder, { name: "Missing" });
  } catch (error) {
    thrown = error;
  }

  expect(thrown).toBeInstanceOf(Error);
  expect(thrown instanceof Error ? thrown.message : "").toBe(
    "Anchor not found"
  );
  expect(existsSync(outputPath)).toBe(false);
});
