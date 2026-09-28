import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

import {
  checkPermission,
  getExecutableName,
  getPermissionInstructions,
  promptAccessibility,
} from "../permissions.ts";

// Mock applescript module
const mockRunAppleScript = mock<(script: string) => Promise<string>>(
  async () => "true"
);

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

    it("should return false when the process is not trusted", async () => {
      mockRunAppleScript.mockResolvedValueOnce("false");

      const result = await checkPermission();
      expect(result).toBe(false);
    });

    it("should probe Accessibility trust rather than only listing processes", async () => {
      mockRunAppleScript.mockResolvedValueOnce("true");

      await checkPermission();

      expect(mockRunAppleScript).toHaveBeenCalledTimes(1);
      const script = mockRunAppleScript.mock.calls[0]?.[0] ?? "";
      expect(script).toContain("AXIsProcessTrusted");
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

  describe("promptAccessibility", () => {
    beforeEach(() => {
      mockRunAppleScript.mockClear();
    });

    it("prompts with AXIsProcessTrustedWithOptions", async () => {
      mockRunAppleScript.mockResolvedValueOnce("false");

      const result = await promptAccessibility();

      expect(result).toBe(false);
      expect(mockRunAppleScript).toHaveBeenCalledTimes(1);
      const script = mockRunAppleScript.mock.calls[0]?.[0] ?? "";
      expect(script).toContain("AXIsProcessTrustedWithOptions");
      expect(script).toContain("AXTrustedCheckOptionPrompt");
    });

    it("returns true when the process is already trusted", async () => {
      mockRunAppleScript.mockResolvedValueOnce("true");

      const result = await promptAccessibility();
      expect(result).toBe(true);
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

    it("should name the desktop app Anchor when running from the app bundle", () => {
      const original = process.execPath;
      Object.defineProperty(process, "execPath", {
        configurable: true,
        value: "/Applications/anchor.app/Contents/MacOS/anchor-server",
      });

      try {
        expect(getExecutableName()).toBe("Anchor");
      } finally {
        Object.defineProperty(process, "execPath", {
          configurable: true,
          value: original,
        });
      }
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
