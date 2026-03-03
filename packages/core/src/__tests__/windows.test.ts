import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

import type { AnchorWindow } from "../types.ts";
import {
  getFallbackPosition,
  getWindows,
  matchWindowToLayout,
  restoreAnchorWindows,
  tokenizeTitle,
} from "../windows.ts";

// Mock the applescript module
const mockRunAppleScript = mock<() => Promise<string>>(() =>
  Promise.resolve("")
);

mock.module("../applescript.ts", () => ({
  runAppleScript: mockRunAppleScript,
}));

// Mock the monitorService module
mock.module("../monitors.ts", () => ({
  getMonitors: mock(() =>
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

  describe("getWindows", () => {
    describe("batched mode (default)", () => {
      it("should parse AppleScript output into AnchorWindow objects", async () => {
        const mockAppleScriptOutput = `
Code, 1234, "main.js", 100, 50, 800, 600, false, true, false
Safari, 5678, "Google", 200, 100, 1000, 700, false, true, true
Terminal, 9012, "zsh", 300, 150, 600, 400, true, true, false
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

        const result = await getWindows();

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

        const result = await getWindows();

        expect(result).toEqual([]);
      });

      it("should handle malformed AppleScript output gracefully", async () => {
        const mockAppleScriptOutput = `
"Code", incomplete line
invalid data
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

        const result = await getWindows();

        expect(result).toEqual([]);
      });

      it("should throw error when AppleScript fails", async () => {
        const mockError = new Error("AppleScript failed");
        mockRunAppleScript.mockRejectedValueOnce(mockError);

        await expect(getWindows()).rejects.toThrow(
          "Failed to list open windows: AppleScript failed"
        );
      });

      it("should handle numeric parsing errors gracefully", async () => {
        const mockAppleScriptOutput = `
"Code", "invalid-pid", "main.js", "invalid-x", "invalid-y", "invalid-width", "invalid-height", false, true, false
        `;

        mockRunAppleScript.mockResolvedValueOnce(mockAppleScriptOutput);

        const result = await getWindows();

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

        const result = await getWindows(undefined, { parallel: true });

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

        const result = await getWindows(undefined, { parallel: true });

        // Should still return windows from successful queries
        expect(result).toHaveLength(1);
        expect(result[0]?.appName).toBe("Code");
      });

      it("should handle empty process list", async () => {
        mockRunAppleScript.mockResolvedValueOnce("");

        const result = await getWindows(undefined, { parallel: true });

        expect(result).toEqual([]);
        expect(mockRunAppleScript).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("restoreAnchorWindows", () => {
    // Helper to create mock current windows output (for getWindows call)
    const mockCurrentWindowsOutput = (windows: AnchorWindow[]) =>
      windows
        .map(
          (w) =>
            `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
        )
        .join("\n");

    const mockSavedWindows: AnchorWindow[] = [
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

    // Current windows with same titles as saved (so they match)
    const mockCurrentWindows: AnchorWindow[] = [
      { ...mockSavedWindows[0]!, x: 0, y: 0 },
      { ...mockSavedWindows[1]!, x: 50, y: 50 },
    ];

    describe("parallel mode (default)", () => {
      it("should execute AppleScript for each app in parallel", async () => {
        // First call is getWindows, then one call per app for positioning
        mockRunAppleScript
          .mockResolvedValueOnce(mockCurrentWindowsOutput(mockCurrentWindows))
          .mockResolvedValue("");

        await restoreAnchorWindows(mockSavedWindows);

        // 1 call for getWindows + 2 calls for positioning (one per app)
        expect(mockRunAppleScript).toHaveBeenCalledTimes(3);

        // Check Code app's AppleScript uses position-based matching
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Code"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set position of w to {100, 50}")
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set size of w to {800, 600}")
        );

        // Check Safari app's AppleScript
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining(
            'set targetApp to first process whose name is "Safari"'
          )
        );
        expect(mockRunAppleScript).toHaveBeenCalledWith(
          expect.stringContaining("set position of w to {200, 100}")
        );
      });

      it("should handle AppleScript failures gracefully in parallel mode", async () => {
        const consoleWarnSpy = spyOn(console, "warn").mockImplementation(
          () => {}
        );

        mockRunAppleScript
          .mockResolvedValueOnce(mockCurrentWindowsOutput(mockCurrentWindows)) // getWindows
          .mockResolvedValueOnce("") // First app succeeds
          .mockRejectedValueOnce(new Error("Window not found")); // Second app fails

        await restoreAnchorWindows(mockSavedWindows);

        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining('Failed to move windows for app "Safari"')
        );

        consoleWarnSpy.mockRestore();
      });
    });

    describe("batched mode", () => {
      it("should execute a single batched AppleScript for all apps", async () => {
        mockRunAppleScript
          .mockResolvedValueOnce(mockCurrentWindowsOutput(mockCurrentWindows)) // getWindows
          .mockResolvedValue("");

        await restoreAnchorWindows(mockSavedWindows, { parallel: false });

        // 1 call for getWindows + 1 batched call for all positioning
        expect(mockRunAppleScript).toHaveBeenCalledTimes(2);

        // Check both apps are in the positioning script with position-based matching
        const calls = mockRunAppleScript.mock.calls;
        const positioningCall = (calls as unknown as string[][])[1]![0]!;

        expect(positioningCall).toContain(
          'set targetApp to first process whose name is "Code"'
        );
        expect(positioningCall).toContain(
          'set targetApp to first process whose name is "Safari"'
        );
        // New position-based matching uses "set position of w to"
        expect(positioningCall).toContain("set position of w to {100, 50}");
        expect(positioningCall).toContain("set position of w to {200, 100}");
      });

      it("should handle AppleScript failures gracefully in batched mode", async () => {
        const consoleWarnSpy = spyOn(console, "warn").mockImplementation(
          () => {}
        );

        mockRunAppleScript
          .mockResolvedValueOnce(mockCurrentWindowsOutput(mockCurrentWindows)) // getWindows
          .mockRejectedValueOnce(new Error("Script failed"));

        await restoreAnchorWindows(mockSavedWindows, { parallel: false });

        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining("Failed to apply window layout")
        );

        consoleWarnSpy.mockRestore();
      });
    });

    it("should clamp window bounds to monitor size", async () => {
      const oversizedSavedWindow: AnchorWindow = {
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

      // Current window with same title
      const currentWindow: AnchorWindow = {
        ...oversizedSavedWindow,
        x: 0,
        y: 0,
        width: 800,
        height: 600,
      };

      mockRunAppleScript
        .mockResolvedValueOnce(mockCurrentWindowsOutput([currentWindow])) // getWindows
        .mockResolvedValue("");

      await restoreAnchorWindows([oversizedSavedWindow]);

      // The window should be clamped to fit within the default monitor (1920x1080)
      expect(mockRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set position of w to {0, 0}")
      );
      expect(mockRunAppleScript).toHaveBeenCalledWith(
        expect.stringContaining("set size of w to {1920, 1080}")
      );
    });

    it("should handle empty layout array", async () => {
      await restoreAnchorWindows([]);

      expect(mockRunAppleScript).not.toHaveBeenCalled();
    });
  });

  describe("tokenizeTitle", () => {
    it("should split title by dash separator", () => {
      const result = tokenizeTitle("foo - bar - baz");
      expect(result).toEqual(["foo", "bar", "baz"]);
    });

    it("should split title by multiple separator types", () => {
      const result = tokenizeTitle("a | b - c / d");
      expect(result).toEqual(["a", "b", "c", "d"]);
    });

    it("should handle em dash separator", () => {
      const result = tokenizeTitle("file.ts — MyProject — Cursor");
      expect(result).toEqual(["file.ts", "MyProject", "Cursor"]);
    });

    it("should return empty array for empty string", () => {
      const result = tokenizeTitle("");
      expect(result).toEqual([]);
    });

    it("should return single token for title without separators", () => {
      const result = tokenizeTitle("SingleWord");
      expect(result).toEqual(["SingleWord"]);
    });

    it("should trim whitespace from tokens", () => {
      const result = tokenizeTitle("  foo  -  bar  ");
      expect(result).toEqual(["foo", "bar"]);
    });

    it("should filter out empty tokens", () => {
      const result = tokenizeTitle("foo - - bar");
      expect(result).toEqual(["foo", "bar"]);
    });

    it("should handle real Cursor window title", () => {
      const result = tokenizeTitle("windows.ts - anchor - Cursor");
      expect(result).toEqual(["windows.ts", "anchor", "Cursor"]);
    });
  });

  describe("matchWindowToLayout", () => {
    const createWindow = (
      overrides: Partial<AnchorWindow> = {}
    ): AnchorWindow => ({
      id: "test-id",
      title: "Test Window",
      appName: "TestApp",
      x: 100,
      y: 100,
      width: 800,
      height: 600,
      isMinimized: false,
      isMaximized: false,
      isVisible: true,
      monitorId: "primary",
      ...overrides,
    });

    it("should return exact title match with index", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).not.toBeNull();
      expect(result!.window).toEqual(savedWindows[0]!);
      expect(result!.index).toBe(0);
    });

    it("should return partial token match when titles share common segments", () => {
      const currentWindow = createWindow({
        title: "fileA.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "fileB.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).not.toBeNull();
      expect(result!.window).toEqual(savedWindows[0]!);
      expect(result!.index).toBe(0);
    });

    it("should return null when no saved windows match appName", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "Google",
          appName: "Safari",
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).toBeNull();
    });

    it("should skip already-used saved windows", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          id: "saved-2",
          title: "other.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 300,
          y: 300,
        }),
      ];

      const usedIndices = new Set([0]); // First window already used
      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        usedIndices
      );
      expect(result).not.toBeNull();
      expect(result!.window).toEqual(savedWindows[1]!);
      expect(result!.index).toBe(1);
    });

    it("should prefer exact match over partial match", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "other.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          id: "saved-2",
          title: "file.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 300,
          y: 300,
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).not.toBeNull();
      expect(result!.window).toEqual(savedWindows[1]!);
      expect(result!.index).toBe(1);
    });

    it("should return window with most shared tokens when multiple partial matches exist", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "other.ts - Cursor", // 1 shared token (Cursor)
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          id: "saved-2",
          title: "different.ts - MyProject - Cursor", // 2 shared tokens (MyProject, Cursor)
          appName: "Cursor",
          x: 300,
          y: 300,
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).not.toBeNull();
      expect(result!.window).toEqual(savedWindows[1]!);
      expect(result!.index).toBe(1);
    });

    it("should return null when no tokens match", () => {
      const currentWindow = createWindow({
        title: "completely - different - title",
        appName: "Cursor",
      });
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "nothing - matches - here",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
      ];

      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        new Set()
      );
      expect(result).toBeNull();
    });

    it("should return correct index when two saved windows have identical properties", () => {
      const currentWindow = createWindow({
        title: "file.ts - MyProject - Cursor",
        appName: "Cursor",
      });
      // Two saved windows with identical positions but index 0 is used
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          id: "saved-2",
          title: "file.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
      ];

      const usedIndices = new Set([0]);
      const result = matchWindowToLayout(
        currentWindow,
        savedWindows,
        usedIndices
      );
      expect(result).not.toBeNull();
      expect(result!.index).toBe(1);
    });
  });

  describe("getFallbackPosition", () => {
    const createWindow = (
      overrides: Partial<AnchorWindow> = {}
    ): AnchorWindow => ({
      id: "test-id",
      title: "Test Window",
      appName: "TestApp",
      x: 100,
      y: 100,
      width: 800,
      height: 600,
      isMinimized: false,
      isMaximized: false,
      isVisible: true,
      monitorId: "primary",
      ...overrides,
    });

    it("should return null when no windows of app exist in layout", () => {
      const savedWindows = [
        createWindow({ appName: "Safari" }),
        createWindow({ appName: "Terminal" }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result).toBeNull();
    });

    it("should return the only window position when single window of app exists", () => {
      const cursorWindow = createWindow({
        appName: "Cursor",
        x: 200,
        y: 200,
        width: 1000,
        height: 800,
      });
      const savedWindows = [createWindow({ appName: "Safari" }), cursorWindow];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result).toEqual(cursorWindow);
    });

    it("should return position when multiple windows have same position", () => {
      const savedWindows = [
        createWindow({
          id: "1",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
        createWindow({
          id: "2",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
        createWindow({
          id: "3",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result?.x).toBe(200);
      expect(result?.y).toBe(200);
    });

    it("should return most common position when windows have different positions", () => {
      const savedWindows = [
        createWindow({
          id: "1",
          appName: "Cursor",
          x: 100,
          y: 100,
          width: 800,
          height: 600,
        }),
        createWindow({
          id: "2",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
        createWindow({
          id: "3",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
        createWindow({
          id: "4",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result?.x).toBe(200);
      expect(result?.y).toBe(200);
      expect(result?.width).toBe(1000);
      expect(result?.height).toBe(800);
    });

    it("should return first encountered position when counts are tied", () => {
      const savedWindows = [
        createWindow({
          id: "1",
          appName: "Cursor",
          x: 100,
          y: 100,
          width: 800,
          height: 600,
        }),
        createWindow({
          id: "2",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      // First encountered should win on tie
      expect(result?.x).toBe(100);
      expect(result?.y).toBe(100);
    });

    it("should consider width and height when determining position uniqueness", () => {
      const savedWindows = [
        createWindow({
          id: "1",
          appName: "Cursor",
          x: 100,
          y: 100,
          width: 800,
          height: 600,
        }),
        createWindow({
          id: "2",
          appName: "Cursor",
          x: 100,
          y: 100,
          width: 1000,
          height: 800,
        }),
        createWindow({
          id: "3",
          appName: "Cursor",
          x: 100,
          y: 100,
          width: 1000,
          height: 800,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      // The 1000x800 position is more common
      expect(result?.width).toBe(1000);
      expect(result?.height).toBe(800);
    });
  });

  describe("restoreAnchorWindows - multi-window scenarios", () => {
    const createWindow = (
      overrides: Partial<AnchorWindow> = {}
    ): AnchorWindow => ({
      id: "test-id",
      title: "Test Window",
      appName: "TestApp",
      x: 100,
      y: 100,
      width: 800,
      height: 600,
      isMinimized: false,
      isMaximized: false,
      isVisible: true,
      monitorId: "primary",
      ...overrides,
    });

    it("should restore multiple windows of same app to their correct positions", async () => {
      // Mock getWindows to return 3 current Cursor windows
      const currentWindows = [
        createWindow({
          id: "cur-1",
          title: "fileA.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          id: "cur-2",
          title: "fileB.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 50,
          y: 50,
        }),
        createWindow({
          id: "cur-3",
          title: "fileC.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 100,
          y: 100,
        }),
      ];

      // Saved layout has 3 Cursor windows at different positions
      // Using positions that fit within 1920x1080 monitor (window height is 600)
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "fileA.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 100,
          y: 50,
        }),
        createWindow({
          id: "saved-2",
          title: "fileB.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 300,
          y: 150,
        }),
        createWindow({
          id: "saved-3",
          title: "fileC.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 500,
          y: 250,
        }),
      ];

      // First call returns current windows, subsequent calls are for positioning
      mockRunAppleScript
        .mockResolvedValueOnce(
          currentWindows
            .map(
              (w) =>
                `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
            )
            .join("\n")
        )
        .mockResolvedValue("");

      await restoreAnchorWindows(savedWindows, { parallel: false });

      // Should have called AppleScript to get current windows + position them
      expect(mockRunAppleScript).toHaveBeenCalled();

      // Verify that positioning script contains all three target positions
      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls[calls.length - 1]![0]!;

      // New position-based matching uses "set position of w to"
      expect(positioningCall).toContain("set position of w to {100, 50}");
      expect(positioningCall).toContain("set position of w to {300, 150}");
      expect(positioningCall).toContain("set position of w to {500, 250}");
    });

    it("should use fallback position for current window not in layout", async () => {
      // Current windows include one not in saved layout
      const currentWindows = [
        createWindow({
          id: "cur-1",
          title: "fileA.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          id: "cur-2",
          title: "newFile.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 50,
          y: 50,
        }),
      ];

      // Saved layout only has one Cursor window
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "fileA.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
          width: 1000,
          height: 800,
        }),
      ];

      mockRunAppleScript
        .mockResolvedValueOnce(
          currentWindows
            .map(
              (w) =>
                `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
            )
            .join("\n")
        )
        .mockResolvedValue("");

      await restoreAnchorWindows(savedWindows, { parallel: false });

      // Both windows should be positioned to the saved position (one matched, one fallback)
      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls[calls.length - 1]![0]!;

      // The fallback should use the most common (only) Cursor position from saved layout
      // New position-based matching uses "set position of w to"
      expect(positioningCall).toContain("set position of w to {200, 200}");
    });

    it("should restore all windows when more current windows than saved configs exist", async () => {
      // 5 current Cursor windows, only 1 saved config
      const currentWindows = Array.from({ length: 5 }, (_, i) =>
        createWindow({
          id: `cur-${i}`,
          title: `file${i}.ts - MyProject - Cursor`,
          appName: "Cursor",
          x: i * 10,
          y: i * 10,
        })
      );

      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file0.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 200,
          y: 100,
        }),
      ];

      mockRunAppleScript
        .mockResolvedValueOnce(
          currentWindows
            .map(
              (w) =>
                `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
            )
            .join("\n")
        )
        .mockResolvedValue("");

      await restoreAnchorWindows(savedWindows, { parallel: false });

      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls[calls.length - 1]![0]!;

      // All 5 windows should get positioned (1 matched + 4 fallbacks)
      // Count occurrences of "set position of w to {200, 100}" — should be 5 mappings
      const positionMatches = positioningCall.match(
        /set position of w to \{200, 100\}/g
      );
      expect(positionMatches).toHaveLength(5);
    });

    it("should generate early-exit AppleScript when multiple windows share same position", async () => {
      // 3 current Cursor windows all at (0, 0)
      const currentWindows = [
        createWindow({
          id: "cur-1",
          title: "file1.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          id: "cur-2",
          title: "file2.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          id: "cur-3",
          title: "file3.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
      ];

      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file1.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 100,
          y: 50,
        }),
        createWindow({
          id: "saved-2",
          title: "file2.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 300,
          y: 150,
        }),
        createWindow({
          id: "saved-3",
          title: "file3.ts - MyProject - Cursor",
          appName: "Cursor",
          x: 500,
          y: 250,
        }),
      ];

      mockRunAppleScript
        .mockResolvedValueOnce(
          currentWindows
            .map(
              (w) =>
                `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
            )
            .join("\n")
        )
        .mockResolvedValue("");

      await restoreAnchorWindows(savedWindows, { parallel: false });

      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls[calls.length - 1]![0]!;

      // The generated AppleScript should use "not matched" guards
      expect(positioningCall).toContain("set matched to false");
      expect(positioningCall).toContain("if not matched and not");

      // All three target positions should be present
      expect(positioningCall).toContain("set position of w to {100, 50}");
      expect(positioningCall).toContain("set position of w to {300, 150}");
      expect(positioningCall).toContain("set position of w to {500, 250}");

      // Should have 3 "set matched to true" lines
      const matchedTrueCount = positioningCall.match(
        /set matched to true/g
      );
      expect(matchedTrueCount).toHaveLength(3);
    });

    it("should skip current window when app not in layout at all", async () => {
      const currentWindows = [
        createWindow({
          id: "cur-1",
          title: "file.ts - Cursor",
          appName: "Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          id: "cur-2",
          title: "Google",
          appName: "Chrome",
          x: 50,
          y: 50,
        }),
      ];

      // Saved layout only has Cursor windows, no Chrome
      const savedWindows = [
        createWindow({
          id: "saved-1",
          title: "file.ts - Cursor",
          appName: "Cursor",
          x: 200,
          y: 200,
        }),
      ];

      mockRunAppleScript
        .mockResolvedValueOnce(
          currentWindows
            .map(
              (w) =>
                `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
            )
            .join("\n")
        )
        .mockResolvedValue("");

      await restoreAnchorWindows(savedWindows, { parallel: false });

      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls[calls.length - 1]![0]!;

      // Should position Cursor window
      expect(positioningCall).toContain('first process whose name is "Cursor"');
      // Should NOT try to position Chrome window (not in layout)
      expect(positioningCall).not.toContain(
        'first process whose name is "Chrome"'
      );
    });
  });
});
