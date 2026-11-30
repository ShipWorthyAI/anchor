import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

import { captureCurrentLayout } from "../capture.ts";
import * as monitors from "../monitors.ts";
import type { AnchorMonitor } from "../monitors.ts";
import * as permissions from "../permissions.ts";
import * as windows from "../windows.ts";
import type { AnchorWindow } from "../windows.ts";

const sampleMonitor: AnchorMonitor = {
  height: 1080,
  id: "monitor1",
  isPrimary: true,
  name: "Main Display",
  scaleFactor: 1,
  width: 1920,
  x: 0,
  y: 0,
};

const sampleWindow: AnchorWindow = {
  appName: "TestApp",
  height: 600,
  id: "window1",
  isMaximized: false,
  isMinimized: false,
  isVisible: true,
  monitorId: "monitor1",
  title: "Test Window",
  width: 800,
  x: 100,
  y: 100,
};

describe("captureCurrentLayout", () => {
  let checkPermission: ReturnType<typeof spyOn>;
  let openAccessibilityPreferences: ReturnType<typeof spyOn>;
  let getMonitors: ReturnType<typeof spyOn>;
  let getWindows: ReturnType<typeof spyOn>;

  beforeEach(() => {
    checkPermission = spyOn(permissions, "checkPermission").mockResolvedValue(
      true
    );
    openAccessibilityPreferences = spyOn(
      permissions,
      "openAccessibilityPreferences"
    ).mockResolvedValue();
    getMonitors = spyOn(monitors, "getMonitors").mockResolvedValue([
      sampleMonitor,
    ]);
    getWindows = spyOn(windows, "getWindows").mockResolvedValue([sampleWindow]);
  });

  afterEach(() => {
    checkPermission.mockRestore();
    openAccessibilityPreferences.mockRestore();
    getMonitors.mockRestore();
    getWindows.mockRestore();
  });

  it("returns monitors and windows when capture succeeds", async () => {
    const result = await captureCurrentLayout();

    expect(result).toEqual({
      monitors: [sampleMonitor],
      windows: [sampleWindow],
    });
    expect(openAccessibilityPreferences).not.toHaveBeenCalled();
  });

  it("does not treat a trusted empty capture as a valid layout", async () => {
    getWindows.mockResolvedValue([]);

    await Promise.resolve(
      expect(captureCurrentLayout()).rejects.toThrow(/windows were captured/i)
    );
    expect(openAccessibilityPreferences).toHaveBeenCalled();
  });

  it("opens Accessibility settings when permission is missing", async () => {
    checkPermission.mockResolvedValue(false);

    await Promise.resolve(
      expect(captureCurrentLayout()).rejects.toThrow(
        /Accessibility permission is required/i
      )
    );
    expect(getWindows).not.toHaveBeenCalled();
    expect(openAccessibilityPreferences).toHaveBeenCalled();
  });
});
