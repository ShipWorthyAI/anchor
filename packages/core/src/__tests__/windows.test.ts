import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

import type { WindowAnchor } from "../types.ts";
import { applyWindowAnchors, getWindowAnchors } from "../windows.ts";

// Mock the applescript module
const mockRunAppleScript = mock<() => Promise<string>>(() =>
  Promise.resolve("")
);

mock.module("../applescript.ts", () => ({
  runAppleScript: mockRunAppleScript,
}));

// Mock the monitorService module
mock.module("../monitors.ts", () => ({
  getMonitorAnchors: mock(() =>
    Promise.resolve([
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
    ])
  ),
}));

describe("windows", () => {
  beforeEach(() => {
    mockRunAppleScript.mockClear();
  });

  describe("getWindowAnchors", () => {
    describe("batched mode (default)", () => {
      it("should parse AppleScript output into WindowAnchor objects", async () => {
        const mockAppleScriptOutput = `
Code, 1234, "main.js", 100, 50, 800, 600, false, true, false
Safari, 5678, "Google", 200, 100, 1000, 700, false, true, true
Terminal, 9012, "zsh", 300, 150, 600, 400, true, true, false
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

        const result = await getWindowAnchors();

        // Batched mode uses a single call
        expect(mockRunAppleScript).toHaveBeenCalledTimes(1);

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
        mockRunAppleScript.mockResolvedValueOnce("");

        const result = await getWindowAnchors();

        expect(result).toEqual([]);
      });

      it("should handle malformed AppleScript output gracefully", async () => {
        const mockAppleScriptOutput = `
"Code", incomplete line
invalid data
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

        const result = await getWindowAnchors();

        expect(result).toEqual([]);
      });

      it("should throw error when AppleScript fails", async () => {
        const mockError = new Error("AppleScript failed");
        mockRunAppleScript.mockRejectedValueOnce(mockError);

        await expect(getWindowAnchors()).rejects.toThrow(
          "Failed to list open windows: AppleScript failed"
        );
      });

      it("should handle numeric parsing errors gracefully", async () => {
        const mockAppleScriptOutput = `
"Code", "invalid-pid", "main.js", "invalid-x", "invalid-y", "invalid-width", "invalid-height", false, true, false
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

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

    describe("parallel mode", () => {
      it("should fetch processes first then query each in parallel", async () => {
        // First call returns process list
        const mockProcessList = `Code,1234
Safari,5678`;

        // Subsequent calls return windows for each process
        const mockCodeWindows = `Code, 1234, "main.js", 100, 50, 800, 600, false, true, false`;
        const mockSafariWindows = `Safari, 5678, "Google", 200, 100, 1000, 700, false, true, true`;

        mockRunAppleScript
          .mockResolvedValueOnce(mockProcessList)
          .mockResolvedValueOnce(mockCodeWindows)
          .mockResolvedValueOnce(mockSafariWindows);

        const result = await getWindowAnchors(undefined, { parallel: true });

        // Parallel mode: 1 call for processes + 1 call per process
        expect(mockRunAppleScript).toHaveBeenCalledTimes(3);

        expect(result).toHaveLength(2);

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
      });

      it("should handle process query failures gracefully", async () => {
        const mockProcessList = `Code,1234
Safari,5678`;

        const mockCodeWindows = `Code, 1234, "main.js", 100, 50, 800, 600, false, true, false`;

        mockRunAppleScript
          .mockResolvedValueOnce(mockProcessList)
          .mockResolvedValueOnce(mockCodeWindows)
          .mockRejectedValueOnce(new Error("Process exited")); // Safari fails

        const result = await getWindowAnchors(undefined, { parallel: true });

        // Should still return windows from successful queries
        expect(result).toHaveLength(1);
        expect(result[0]?.appName).toBe("Code");
      });

      it("should handle empty process list", async () => {
        mockRunAppleScript.mockResolvedValueOnce("");

        const result = await getWindowAnchors(undefined, { parallel: true });

        expect(result).toEqual([]);
        expect(mockRunAppleScript).toHaveBeenCalledTimes(1);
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

    describe("parallel mode (default)", () => {
      it("should execute AppleScript for each window in parallel", async () => {
        mockRunAppleScript.mockResolvedValue("");

        await applyWindowAnchors(mockWindows);

        // Uses parallel execution - one call per window
        expect(mockRunAppleScript).toHaveBeenCalledTimes(2);

        // Check first window's AppleScript
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Code"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetWindow to first window whose name is "main.js"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set position of targetWindow to {100, 50}")
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set size of targetWindow to {800, 600}")
        );

        // Check second window's AppleScript
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Safari"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetWindow to first window whose name is "Google"'
          )
        );
      });

      it("should handle AppleScript failures gracefully in parallel mode", async () => {
        const consoleWarnSpy = spyOn(console, "warn").mockImplementation(
          () => {}
        );

        mockRunAppleScript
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
    });

    describe("batched mode", () => {
      it("should execute a single batched AppleScript for all windows", async () => {
        mockRunAppleScript.mockResolvedValue("");

        await applyWindowAnchors(mockWindows, { parallel: false });

        // Uses batched execution - single call for all windows
        expect(mockRunAppleScript).toHaveBeenCalledTimes(1);

        // Check both windows are in the same script
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Code"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Safari"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set position of targetWindow to {100, 50}")
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set position of targetWindow to {200, 100}")
        );
      });

      it("should handle AppleScript failures gracefully in batched mode", async () => {
        const consoleWarnSpy = spyOn(console, "warn").mockImplementation(
          () => {}
        );

        mockRunAppleScript.mockRejectedValueOnce(new Error("Script failed"));

        await applyWindowAnchors(mockWindows, { parallel: false });

        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining("Failed to apply window layout")
        );

        consoleWarnSpy.mockRestore();
      });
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

      mockRunAppleScript.mockResolvedValue("");

      await applyWindowAnchors([oversizedWindow]);

      // The window should be clamped to fit within the default monitor (1920x1080)
      expect(mockRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set position of targetWindow to {0, 0}")
      );
      expect(mockRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set size of targetWindow to {1920, 1080}")
      );
    });

    it("should handle empty layout array", async () => {
      await applyWindowAnchors([]);

      expect(mockRunAppleScript).not.toHaveBeenCalled();
    });
  });
});
