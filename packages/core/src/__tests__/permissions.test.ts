import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

import {
  checkPermission,
  getExecutableName,
  getPermissionInstructions,
} from "../permissions.ts";

// Mock applescript module
const mockRunAppleScript = mock(async () => "true");

mock.module("../applescript.ts", () => ({
  runAppleScript: mockRunAppleScript,
}));

describe("permissions", () => {
  describe("checkPermission", () => {
    beforeEach(() => {
      mockRunAppleScript.mockClear();
    });

    it("should return true when AppleScript runs successfully", async () => {
      mockRunAppleScript.mockResolvedValueOnce("true");

      const result = await checkPermission();
      expect(result).toBe(true);
    });

    it("should return false when assistive access error occurs", async () => {
      mockRunAppleScript.mockRejectedValueOnce(
        new Error(
          "System Events got an error: osascript is not allowed assistive access"
        )
      );

      const result = await checkPermission();
      expect(result).toBe(false);
    });

    it("should return false when not allowed error occurs", async () => {
      mockRunAppleScript.mockRejectedValueOnce(
        new Error(
          "execution error: System Events got an error: anchor is not allowed"
        )
      );

      const result = await checkPermission();
      expect(result).toBe(false);
    });

    it("should rethrow non-permission errors", async () => {
      const otherError = new Error("Some other error");
      mockRunAppleScript.mockRejectedValueOnce(otherError);

      await Promise.resolve(
        expect(checkPermission()).rejects.toThrow(otherError)
      );
    });
  });

  describe("getExecutableName", () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it("should return Terminal as default", () => {
      process.env.TERM_PROGRAM = undefined;
      expect(getExecutableName()).toBe("Terminal");
    });

    it("should map iTerm.app correctly", () => {
      process.env.TERM_PROGRAM = "iTerm.app";
      expect(getExecutableName()).toBe("iTerm");
    });

    it("should map Apple_Terminal correctly", () => {
      process.env.TERM_PROGRAM = "Apple_Terminal";
      expect(getExecutableName()).toBe("Terminal");
    });

    it("should map vscode correctly", () => {
      process.env.TERM_PROGRAM = "vscode";
      expect(getExecutableName()).toBe("Visual Studio Code");
    });

    it("should return unmapped terminal names as-is", () => {
      process.env.TERM_PROGRAM = "CustomTerminal";
      expect(getExecutableName()).toBe("CustomTerminal");
    });
  });

  describe("getPermissionInstructions", () => {
    it("should include the executable name in instructions", () => {
      process.env.TERM_PROGRAM = "vscode";
      const instructions = getPermissionInstructions();

      expect(instructions).toContain("Visual Studio Code");
      expect(instructions).toContain("Anchor needs accessibility permissions");
      expect(instructions).toContain(
        "System Preferences > Privacy & Security > Accessibility"
      );
    });
  });
});
