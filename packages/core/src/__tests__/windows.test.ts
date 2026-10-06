import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

import * as monitorService from "../monitors.ts";
import type { AnchorWindow } from "../types.ts";
import {
  getFallbackPosition,
  getWindows,
  matchWindowToLayout,
  restoreAnchorWindows,
  tokenizeTitle,
} from "../windows.ts";

// Mock the applescript module
const mockRunAppleScript = mock<() => Promise<string>>(async () => "true");

mock.module("../applescript.ts", () => ({
  runAppleScript: mockRunAppleScript,
}));

// Mock the monitorService module
const primaryMonitor = {
  height: 1080,
  id: "primary",
  isPrimary: true,
  name: "Primary Monitor",
  scaleFactor: 1,
  width: 1920,
  x: 0,
  y: 0,
};
mock.module("../monitors.ts", () => ({
  getMonitors: mock(async () => [primaryMonitor]),
}));

function mockCurrentWindowsOutput(windows: AnchorWindow[]) {
  return windows
    .map(
      (w) =>
        `${w.appName}, 1234, "${w.title}", ${w.x}, ${w.y}, ${w.width}, ${w.height}, false, true, false`
    )
    .join("\n");
}

function createWindow(overrides: Partial<AnchorWindow> = {}): AnchorWindow {
  return {
    appName: "TestApp",
    height: 600,
    id: "test-id",
    isMaximized: false,
    isMinimized: false,
    isVisible: true,
    monitorId: "primary",
    title: "Test Window",
    width: 800,
    x: 100,
    y: 100,
    ...overrides,
  };
}

describe("windows", () => {
  beforeEach(() => {
    mockRunAppleScript.mockReset().mockResolvedValue("true");
  });

  it("restores an office window above the laptop to its external-monitor coordinates", async () => {
    const monitorSpy = spyOn(monitorService, "getMonitors").mockResolvedValue([
      {
        id: "1",
        name: "Built-in Retina Display",
        isPrimary: true,
        x: 0,
        y: 0,
        width: 1728,
        height: 1117,
        scaleFactor: 2,
      },
      {
        id: "5",
        name: "LG QHD",
        isPrimary: false,
        x: 1728,
        y: 720,
        width: 2560,
        height: 1440,
        scaleFactor: 1,
      },
    ]);
    try {
      const saved = createWindow({
        appName: "OrbStack",
        title: "OrbStack",
        monitorId: "1",
        x: 1728,
        y: -1013,
        width: 1846,
        height: 1410,
      });
      mockRunAppleScript
        .mockResolvedValueOnce(
          mockCurrentWindowsOutput([
            createWindow({
              appName: "OrbStack",
              title: "OrbStack",
              x: 0,
              y: 33,
              width: 1728,
              height: 1084,
            }),
          ])
        )
        .mockResolvedValue("");
      await restoreAnchorWindows([saved]);
      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      expect(calls.at(-1)![0]).toContain("set position of w to {1728, -1013}");
      expect(calls.at(-1)![0]).toContain("set size of w to {1846, 1410}");
    } finally {
      monitorSpy.mockResolvedValue([primaryMonitor]);
    }
  });

  it("assigns windows above the laptop to the external monitor when capturing", async () => {
    mockRunAppleScript.mockResolvedValueOnce(
      mockCurrentWindowsOutput([createWindow({ x: 1728, y: -1013 })])
    );
    const windows = await getWindows([
      {
        id: "1",
        name: "Built-in Retina Display",
        isPrimary: true,
        x: 0,
        y: 0,
        width: 1728,
        height: 1117,
        scaleFactor: 2,
      },
      {
        id: "5",
        name: "LG QHD",
        isPrimary: false,
        x: 1728,
        y: 720,
        width: 2560,
        height: 1440,
        scaleFactor: 1,
      },
    ]);
    expect(windows[0]?.monitorId).toBe("5");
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
          appName: "Code",
          height: 600,
          id: "1234-main.js",
          isMaximized: false,
          isMinimized: false,
          isVisible: true,
          monitorId: "primary",
          title: "main.js",
          width: 800,
          x: 100,
          y: 50,
        });

        expect(result[1]).toEqual({
          appName: "Safari",
          height: 700,
          id: "5678-Google",
          isMaximized: true,
          isMinimized: false,
          isVisible: true,
          monitorId: "primary",
          title: "Google",
          width: 1000,
          x: 200,
          y: 100,
        });

        expect(result[2]).toEqual({
          appName: "Terminal",
          height: 400,
          id: "9012-zsh",
          isMaximized: false,
          isMinimized: true,
          isVisible: true,
          monitorId: "primary",
          title: "zsh",
          width: 600,
          x: 300,
          y: 150,
        });
      });

      it("should handle empty AppleScript output", async () => {
        mockRunAppleScript.mockResolvedValueOnce("");

        const result = await getWindows();

        expect(result).toEqual([]);
      });

      it("should throw when assistive access is denied after listing no windows", async () => {
        mockRunAppleScript
          .mockResolvedValueOnce("")
          .mockResolvedValueOnce("false");

        await Promise.resolve(
          expect(getWindows()).rejects.toThrow("Permission denied")
        );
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

        await Promise.resolve(
          expect(getWindows()).rejects.toThrow(
            "Failed to list open windows: AppleScript failed"
          )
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
          appName: "Code",
          height: 100,
          id: "invalid-pid-main.js",
          isMaximized: false,
          isMinimized: false,
          isVisible: true,
          monitorId: "primary",
          title: "main.js",
          width: 100,
          x: 0,
          y: 0,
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
          appName: "Code",
          height: 600,
          id: "1234-main.js",
          isMaximized: false,
          isMinimized: false,
          isVisible: true,
          monitorId: "primary",
          title: "main.js",
          width: 800,
          x: 100,
          y: 50,
        });

        expect(result[1]).toEqual({
          appName: "Safari",
          height: 700,
          id: "5678-Google",
          isMaximized: true,
          isMinimized: false,
          isVisible: true,
          monitorId: "primary",
          title: "Google",
          width: 1000,
          x: 200,
          y: 100,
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
        // Process list + Accessibility probe to distinguish "no windows" from
        // a permission failure that the listing script swallowed.
        expect(mockRunAppleScript).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe("restoreAnchorWindows", () => {
    const mockSavedWindows: AnchorWindow[] = [
      {
        appName: "Code",
        height: 600,
        id: "1234-main.js",
        isMaximized: false,
        isMinimized: false,
        isVisible: true,
        monitorId: "primary",
        title: "main.js",
        width: 800,
        x: 100,
        y: 50,
      },
      {
        appName: "Safari",
        height: 700,
        id: "5678-Google",
        isMaximized: false,
        isMinimized: false,
        isVisible: true,
        monitorId: "primary",
        title: "Google",
        width: 1000,
        x: 200,
        y: 100,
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
        const { calls } = mockRunAppleScript.mock;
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
        appName: "TestApp",
        height: 2000,
        id: "oversized",
        isMaximized: false,
        isMinimized: false,
        isVisible: true,
        monitorId: "primary",
        title: "Oversized Window",
        width: 3000,
        x: -100,
        y: -100,
      };

      // Current window with same title
      const currentWindow: AnchorWindow = {
        ...oversizedSavedWindow,
        height: 600,
        width: 800,
        x: 0,
        y: 0,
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
    it.each(["Example Editor", "Example Browser", "Example Terminal"])(
      "does not match unrelated %s windows through a shared app label",
      (appName) => {
        const current = createWindow({
          appName,
          title: `new.ts - ExtraProject - ${appName}`,
        });
        const saved = [
          createWindow({
            appName,
            title: `saved.ts - SavedProject - ${appName}`,
          }),
        ];
        expect(matchWindowToLayout(current, saved, new Set())).toBeNull();
      }
    );

    it("ignores app labels with different capitalization", () => {
      const current = createWindow({
        appName: "Example App",
        title: "New document — EXAMPLE APP",
      });
      const saved = [
        createWindow({
          appName: "Example App",
          title: "Saved document — example app",
        }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())).toBeNull();
    });

    it("matches an exact app-only window title", () => {
      const current = createWindow({
        appName: "Example App",
        title: "Example App",
      });
      const saved = [
        createWindow({ appName: "Example App", title: "Example App" }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())?.index).toBe(0);
    });

    it("matches changed content within the same context for an arbitrary app", () => {
      const current = createWindow({
        appName: "Example App",
        title: "new.txt — same-project — Example App",
      });
      const saved = [
        createWindow({
          appName: "Example App",
          title: "old.txt — same-project — Example App",
        }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())?.index).toBe(0);
    });

    it("does not match shared content across different contexts for an arbitrary app", () => {
      const current = createWindow({
        appName: "Example App",
        title: "package.json — new-project",
      });
      const saved = [
        createWindow({
          appName: "Example App",
          title: "package.json — saved-project",
        }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())).toBeNull();
    });

    it("does not match an unlisted Cursor workspace through the app name", () => {
      const current = createWindow({
        appName: "Cursor",
        title: "new.ts - ExtraProject - Cursor",
      });
      const saved = [
        createWindow({
          appName: "Cursor",
          title: "saved.ts - SavedProject - Cursor",
        }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())).toBeNull();
    });

    it("keeps hyphenated Cursor workspace names distinct", () => {
      const current = createWindow({
        appName: "Cursor",
        title: "package.json — inkind-new-service",
      });
      const saved = [
        createWindow({
          appName: "Cursor",
          title: "package.json — inkind-hotel-service",
        }),
      ];
      expect(matchWindowToLayout(current, saved, new Set())).toBeNull();
    });

    it("should return exact title match with index", () => {
      const currentWindow = createWindow({
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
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
        appName: "Cursor",
        title: "fileA.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "fileB.ts - MyProject - Cursor",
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
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Safari",
          id: "saved-1",
          title: "Google",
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
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "other.ts - MyProject - Cursor",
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
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "other.ts - MyProject - Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "file.ts - MyProject - Cursor",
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
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "other.ts - Cursor", // 1 shared token (Cursor)
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "different.ts - MyProject - Cursor", // 2 shared tokens (MyProject, Cursor)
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
        appName: "Cursor",
        title: "completely - different - title",
      });
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "nothing - matches - here",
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
        appName: "Cursor",
        title: "file.ts - MyProject - Cursor",
      });
      // Two saved windows with identical positions but index 0 is used
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file.ts - MyProject - Cursor",
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "file.ts - MyProject - Cursor",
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
        height: 800,
        width: 1000,
        x: 200,
        y: 200,
      });
      const savedWindows = [createWindow({ appName: "Safari" }), cursorWindow];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result).toEqual(cursorWindow);
    });

    it("should return position when multiple windows have same position", () => {
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "1",
          width: 1000,
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "2",
          width: 1000,
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "3",
          width: 1000,
          x: 200,
          y: 200,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      expect(result?.x).toBe(200);
      expect(result?.y).toBe(200);
    });

    it("should return most common position when windows have different positions", () => {
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          height: 600,
          id: "1",
          width: 800,
          x: 100,
          y: 100,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "2",
          width: 1000,
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "3",
          width: 1000,
          x: 200,
          y: 200,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "4",
          width: 1000,
          x: 200,
          y: 200,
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
          appName: "Cursor",
          height: 600,
          id: "1",
          width: 800,
          x: 100,
          y: 100,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "2",
          width: 1000,
          x: 200,
          y: 200,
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
          appName: "Cursor",
          height: 600,
          id: "1",
          width: 800,
          x: 100,
          y: 100,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "2",
          width: 1000,
          x: 100,
          y: 100,
        }),
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "3",
          width: 1000,
          x: 100,
          y: 100,
        }),
      ];

      const result = getFallbackPosition("Cursor", savedWindows);
      // The 1000x800 position is more common
      expect(result?.width).toBe(1000);
      expect(result?.height).toBe(800);
    });
  });

  describe("restoreAnchorWindows - multi-window scenarios", () => {
    it("reserves listed Cursor windows before matching an extra window in the same workspace", async () => {
      const saved = [
        createWindow({
          appName: "Cursor",
          title: "saved.ts - SpecialProject - Cursor",
          x: 100,
          y: 50,
        }),
        createWindow({
          appName: "Cursor",
          title: "file.ts - ProjectA - Cursor",
          x: 300,
          y: 150,
        }),
        createWindow({
          appName: "Cursor",
          title: "file.ts - ProjectB - Cursor",
          x: 300,
          y: 150,
        }),
      ];
      const current = [
        createWindow({
          appName: "Cursor",
          title: "extra.ts - SpecialProject - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Cursor",
          title: saved[0]!.title,
          x: 50,
          y: 50,
        }),
      ];
      mockRunAppleScript
        .mockResolvedValueOnce(mockCurrentWindowsOutput(current))
        .mockResolvedValue("");
      await restoreAnchorWindows(saved, { parallel: false });
      const script = (
        mockRunAppleScript.mock.calls as unknown as string[][]
      ).at(-1)![0]!;
      expect(script).toContain(
        "if posX = 0 and posY = 0 then\n            set position of w to {300, 150}"
      );
      expect(script).toContain(
        "if posX = 50 and posY = 50 then\n            set position of w to {100, 50}"
      );
    });
    it.each(["Cursor", "Example Editor", "Example Browser"])(
      "uses the most common saved %s bounds for an extra context before listed windows",
      async (appName) => {
        const saved = [
          createWindow({
            appName,
            title: `file.ts - SpecialProject - ${appName}`,
            x: 100,
            y: 50,
          }),
          createWindow({
            appName,
            title: `file.ts - ProjectA - ${appName}`,
            x: 300,
            y: 150,
          }),
          createWindow({
            appName,
            title: `file.ts - ProjectB - ${appName}`,
            x: 300,
            y: 150,
          }),
        ];
        const current = [
          createWindow({
            appName,
            title: `file.ts - ExtraProject - ${appName}`,
            x: 0,
            y: 0,
          }),
          createWindow({
            appName,
            title: saved[1]!.title,
            x: 50,
            y: 50,
          }),
        ];
        mockRunAppleScript
          .mockResolvedValueOnce(mockCurrentWindowsOutput(current))
          .mockResolvedValue("");
        await restoreAnchorWindows(saved, { parallel: false });
        const script = (
          mockRunAppleScript.mock.calls as unknown as string[][]
        ).at(-1)![0]!;
        expect(script).toContain(
          "if posX = 0 and posY = 0 then\n            set position of w to {300, 150}"
        );
        expect(script).toContain(
          "if posX = 50 and posY = 50 then\n            set position of w to {300, 150}"
        );
      }
    );

    it("should restore multiple windows of same app to their correct positions", async () => {
      // Mock getWindows to return 3 current Cursor windows
      const currentWindows = [
        createWindow({
          appName: "Cursor",
          id: "cur-1",
          title: "fileA.ts - MyProject - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Cursor",
          id: "cur-2",
          title: "fileB.ts - MyProject - Cursor",
          x: 50,
          y: 50,
        }),
        createWindow({
          appName: "Cursor",
          id: "cur-3",
          title: "fileC.ts - MyProject - Cursor",
          x: 100,
          y: 100,
        }),
      ];

      // Saved layout has 3 Cursor windows at different positions
      // Using positions that fit within 1920x1080 monitor (window height is 600)
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "fileA.ts - MyProject - Cursor",
          x: 100,
          y: 50,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "fileB.ts - MyProject - Cursor",
          x: 300,
          y: 150,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-3",
          title: "fileC.ts - MyProject - Cursor",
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
      const positioningCall = calls.at(-1)![0]!;

      // New position-based matching uses "set position of w to"
      expect(positioningCall).toContain("set position of w to {100, 50}");
      expect(positioningCall).toContain("set position of w to {300, 150}");
      expect(positioningCall).toContain("set position of w to {500, 250}");
    });

    it("should use fallback position for current window not in layout", async () => {
      // Current windows include one not in saved layout
      const currentWindows = [
        createWindow({
          appName: "Cursor",
          id: "cur-1",
          title: "fileA.ts - MyProject - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Cursor",
          id: "cur-2",
          title: "newFile.ts - MyProject - Cursor",
          x: 50,
          y: 50,
        }),
      ];

      // Saved layout only has one Cursor window
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          height: 800,
          id: "saved-1",
          title: "fileA.ts - MyProject - Cursor",
          width: 1000,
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

      // Both windows should be positioned to the saved position (one matched, one fallback)
      const calls = mockRunAppleScript.mock.calls as unknown as string[][];
      const positioningCall = calls.at(-1)![0]!;

      // The fallback should use the most common (only) Cursor position from saved layout
      // New position-based matching uses "set position of w to"
      expect(positioningCall).toContain("set position of w to {200, 200}");
    });

    it("should restore all windows when more current windows than saved configs exist", async () => {
      // 5 current Cursor windows, only 1 saved config
      const currentWindows = Array.from({ length: 5 }, (_, i) =>
        createWindow({
          appName: "Cursor",
          id: `cur-${i}`,
          title: `file${i}.ts - MyProject - Cursor`,
          x: i * 10,
          y: i * 10,
        })
      );

      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file0.ts - MyProject - Cursor",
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
      const positioningCall = calls.at(-1)![0]!;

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
          appName: "Cursor",
          id: "cur-1",
          title: "file1.ts - MyProject - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Cursor",
          id: "cur-2",
          title: "file2.ts - MyProject - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Cursor",
          id: "cur-3",
          title: "file3.ts - MyProject - Cursor",
          x: 0,
          y: 0,
        }),
      ];

      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file1.ts - MyProject - Cursor",
          x: 100,
          y: 50,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-2",
          title: "file2.ts - MyProject - Cursor",
          x: 300,
          y: 150,
        }),
        createWindow({
          appName: "Cursor",
          id: "saved-3",
          title: "file3.ts - MyProject - Cursor",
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
      const positioningCall = calls.at(-1)![0]!;

      // The generated AppleScript should use "not matched" guards
      expect(positioningCall).toContain("set matched to false");
      expect(positioningCall).toContain("if not matched and not");

      // All three target positions should be present
      expect(positioningCall).toContain("set position of w to {100, 50}");
      expect(positioningCall).toContain("set position of w to {300, 150}");
      expect(positioningCall).toContain("set position of w to {500, 250}");

      // Should have 3 "set matched to true" lines
      const matchedTrueCount = positioningCall.match(/set matched to true/g);
      expect(matchedTrueCount).toHaveLength(3);
    });

    it("should skip current window when app not in layout at all", async () => {
      const currentWindows = [
        createWindow({
          appName: "Cursor",
          id: "cur-1",
          title: "file.ts - Cursor",
          x: 0,
          y: 0,
        }),
        createWindow({
          appName: "Chrome",
          id: "cur-2",
          title: "Google",
          x: 50,
          y: 50,
        }),
      ];

      // Saved layout only has Cursor windows, no Chrome
      const savedWindows = [
        createWindow({
          appName: "Cursor",
          id: "saved-1",
          title: "file.ts - Cursor",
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
      const positioningCall = calls.at(-1)![0]!;

      // Should position Cursor window
      expect(positioningCall).toContain('first process whose name is "Cursor"');
      // Should NOT try to position Chrome window (not in layout)
      expect(positioningCall).not.toContain(
        'first process whose name is "Chrome"'
      );
    });
  });
});
