import {
  beforeEach,
  describe,
  expect,
  it,
  type MockedFunction,
  vi,
} from "vitest";
import type { WindowAnchor } from "../types.ts";
import { applyWindowAnchors, getWindowAnchors } from "../windows.ts";

// Mock the applescript module
vi.mock("../applescript.ts", async (importOriginal) => ({
  ...(await importOriginal()),
  runAppleScript: vi.fn(),
}));

// Mock the monitorService module
vi.mock("../monitors.ts", async (importOriginal) => ({
  ...(await importOriginal()),
  getMonitorAnchors: vi.fn().mockResolvedValue([
    {
      id: "primary",
      name: "Primary Monitor",
      width: 1920,
      height: 1080,
      x: 0,
      y: 0,
      isPrimary: true,
      scaleFactor: 1,
    },
  ]),
}));

import { runAppleScript } from "../applescript.ts";

const mockedRunAppleScript = vi.mocked(runAppleScript) as MockedFunction<
  typeof runAppleScript
>;

describe("windows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getWindowAnchors", () => {
    it("should parse AppleScript output into WindowAnchor objects", async () => {
      const mockAppleScriptOutput = `
Code, 1234, "main.js", 100, 50, 800, 600, false, true, false
Safari, 5678, "Google", 200, 100, 1000, 700, false, true, true
Terminal, 9012, "zsh", 300, 150, 600, 400, true, true, false
      `;

      mockedRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

      const result = await getWindowAnchors();

      expect(result).toHaveLength(3);

      expect(result[0]).toEqual({
        id: "1234-main.js",
        title: "main.js",
        appName: "Code",
        x: 100,
        y: 50,
        width: 800,
        height: 600,
        isMinimized: false,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      });

      expect(result[1]).toEqual({
        id: "5678-Google",
        title: "Google",
        appName: "Safari",
        x: 200,
        y: 100,
        width: 1000,
        height: 700,
        isMinimized: false,
        isMaximized: true,
        isVisible: true,
        monitorId: "primary",
      });

      expect(result[2]).toEqual({
        id: "9012-zsh",
        title: "zsh",
        appName: "Terminal",
        x: 300,
        y: 150,
        width: 600,
        height: 400,
        isMinimized: true,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      });
    });

    it("should handle empty AppleScript output", async () => {
      mockedRunAppleScript.mockResolvedValueOnce("");

      const result = await getWindowAnchors();

      expect(result).toEqual([]);
    });

    it("should handle malformed AppleScript output gracefully", async () => {
      const mockAppleScriptOutput = `
"Code", incomplete line
invalid data
      `;

      mockedRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

      const result = await getWindowAnchors();

      expect(result).toEqual([]);
    });

    it("should throw error when AppleScript fails", async () => {
      const mockError = new Error("AppleScript failed");
      mockedRunAppleScript.mockRejectedValueOnce(mockError);

      await expect(getWindowAnchors()).rejects.toThrow(
        "Failed to list open windows: AppleScript failed"
      );
    });

    it("should handle numeric parsing errors gracefully", async () => {
      const mockAppleScriptOutput = `
"Code", "invalid-pid", "main.js", "invalid-x", "invalid-y", "invalid-width", "invalid-height", false, true, false
      `;

      mockedRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

      const result = await getWindowAnchors();

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        id: "invalid-pid-main.js",
        title: "main.js",
        appName: "Code",
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        isMinimized: false,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      });
    });
  });

  describe("applyWindowAnchors", () => {
    const mockWindows: WindowAnchor[] = [
      {
        id: "1234-main.js",
        title: "main.js",
        appName: "Code",
        x: 100,
        y: 50,
        width: 800,
        height: 600,
        isMinimized: false,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      },
      {
        id: "5678-Google",
        title: "Google",
        appName: "Safari",
        x: 200,
        y: 100,
        width: 1000,
        height: 700,
        isMinimized: false,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      },
    ];

    it("should generate correct AppleScript for each window", async () => {
      mockedRunAppleScript.mockResolvedValue("");

      await applyWindowAnchors(mockWindows);

      expect(mockedRunAppleScript).toHaveBeenCalledTimes(2);

      // Check first window's AppleScript
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining(
          'set targetApp to first process whose name is "Code"'
        )
      );
      // Should try exact title match first
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining(
          'set targetWindow to first window whose name is "main.js"'
        )
      );
      // Should have fallback logic
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("if not windowMoved then")
      );
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("set targetWindow to window 1")
      );
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("set position of targetWindow to {100, 50}")
      );
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("set size of targetWindow to {800, 600}")
      );

      // Check second window's AppleScript
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining(
          'set targetApp to first process whose name is "Safari"'
        )
      );
      expect(mockedRunAppleScript).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining(
          'set targetWindow to first window whose name is "Google"'
        )
      );
    });

    it("should handle AppleScript failures gracefully", async () => {
      const consoleWarnSpy = vi
        .spyOn(console, "warn")
        .mockImplementation(() => {});

      mockedRunAppleScript
        .mockResolvedValueOnce("") // First window succeeds
        .mockRejectedValueOnce(new Error("Window not found")); // Second window fails

      await applyWindowAnchors(mockWindows);

      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Failed to move window "Google" for app "Safari"'
        )
      );

      consoleWarnSpy.mockRestore();
    });

    it("should clamp window bounds to monitor size", async () => {
      const oversizedWindow: WindowAnchor = {
        id: "oversized",
        title: "Oversized Window",
        appName: "TestApp",
        x: -100,
        y: -100,
        width: 3000,
        height: 2000,
        isMinimized: false,
        isMaximized: false,
        isVisible: true,
        monitorId: "primary",
      };

      mockedRunAppleScript.mockResolvedValue("");

      await applyWindowAnchors([oversizedWindow]);

      // The window should be clamped to fit within the default monitor (1920x1080)
      expect(mockedRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set position of targetWindow to {0, 0}")
      );
      expect(mockedRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set size of targetWindow to {1920, 1080}")
      );
    });

    it("should handle empty layout array", async () => {
      await applyWindowAnchors([]);

      expect(mockedRunAppleScript).not.toHaveBeenCalled();
    });
  });
});
