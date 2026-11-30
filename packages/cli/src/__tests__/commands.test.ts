import { describe, expect, it, mock, spyOn } from "bun:test";

import { Anchor } from "@shipworthy/anchor";
import type { AnchorMonitor, AnchorWindow } from "@shipworthy/anchor";

import { getListExitCode } from "../commands/list.tsx";
import { getPermissionsExitCode } from "../commands/permissions.tsx";
import { getRemoveExitCode } from "../commands/remove.tsx";
import {
  getRestoreExitCode,
  handleRestoreAnchor,
  runRestore,
} from "../commands/restore.tsx";
import type { RestoreState } from "../commands/restore.tsx";
import { getSaveExitCode, runSave } from "../commands/save.tsx";
import type { SaveState } from "../commands/save.tsx";

const sampleMonitor: AnchorMonitor = {
  height: 1080,
  id: "monitor-1",
  isPrimary: true,
  name: "Built-in Retina Display",
  scaleFactor: 2,
  width: 1920,
  x: 0,
  y: 0,
};

const sampleWindow: AnchorWindow = {
  appName: "Finder",
  height: 700,
  id: "window-1",
  isMaximized: false,
  isMinimized: false,
  isVisible: true,
  monitorId: "monitor-1",
  title: "Home",
  width: 900,
  x: 100,
  y: 120,
};

function createSampleAnchor(name = "work"): Anchor {
  return new Anchor({
    monitors: [sampleMonitor],
    name,
    timestamp: new Date("2026-01-01T00:00:00.000Z"),
    windows: [sampleWindow],
  });
}

describe("save dry-run vs verbose behavior", () => {
  it("saves normally and never enters dry_run when --verbose is enabled", async () => {
    const states: SaveState[] = [];
    const createdAnchor = createSampleAnchor("work");
    const saveSpy = spyOn(createdAnchor, "save").mockResolvedValue();

    await runSave({
      deps: {
        captureCurrentLayout: mock(async () => ({
          monitors: [sampleMonitor],
          windows: [sampleWindow],
        })),
        createAnchor: mock(() => createdAnchor),
        getAnchors: mock(async () => []),
      },
      dryRun: false,
      name: "work",
      setState: (state) => {
        states.push(state);
      },
      verbose: true,
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(states.some((state) => state.status === "dry_run")).toBe(false);

    const finalState = states.at(-1);
    expect(finalState?.status).toBe("success");
    if (finalState?.status === "success") {
      expect(finalState.verbose).toBe(true);
      expect(finalState.isUpdate).toBe(false);
    }
  });

  it("enters dry_run and skips save when --dry-run is enabled", async () => {
    const states: SaveState[] = [];
    const createdAnchor = createSampleAnchor("work");
    const saveSpy = spyOn(createdAnchor, "save").mockResolvedValue();

    await runSave({
      deps: {
        captureCurrentLayout: mock(async () => ({
          monitors: [sampleMonitor],
          windows: [sampleWindow],
        })),
        createAnchor: mock(() => createdAnchor),
        getAnchors: mock(async () => []),
      },
      dryRun: true,
      name: "work",
      setState: (state) => {
        states.push(state);
      },
      verbose: false,
    });

    expect(saveSpy).not.toHaveBeenCalled();
    expect(states.at(-1)?.status).toBe("dry_run");
  });

  it("enters dry_run without saving when both --dry-run and --verbose are enabled", async () => {
    const states: SaveState[] = [];
    const createdAnchor = createSampleAnchor("work");
    const saveSpy = spyOn(createdAnchor, "save").mockResolvedValue();

    await runSave({
      deps: {
        captureCurrentLayout: mock(async () => ({
          monitors: [sampleMonitor],
          windows: [sampleWindow],
        })),
        createAnchor: mock(() => createdAnchor),
        getAnchors: mock(async () => []),
      },
      dryRun: true,
      name: "work",
      setState: (state) => {
        states.push(state);
      },
      verbose: true,
    });

    expect(saveSpy).not.toHaveBeenCalled();
    expect(states.at(-1)?.status).toBe("dry_run");
  });

  it("sets no_permission state when accessibility permission is missing", async () => {
    const states: SaveState[] = [];

    await runSave({
      deps: {
        captureCurrentLayout: mock(async () => {
          throw new Error("Accessibility permission is required");
        }),
        createAnchor: mock(() => createSampleAnchor()),
        getAnchors: mock(async () => []),
      },
      setState: (state) => {
        states.push(state);
      },
    });

    const finalState = states.at(-1);
    expect(finalState?.status).toBe("no_permission");
    expect(getSaveExitCode(finalState!)).toBe(1);
  });
});

describe("restore dry-run vs verbose behavior", () => {
  it("restores normally and never enters dry_run when --verbose is enabled", async () => {
    const states: RestoreState[] = [];
    const anchor = createSampleAnchor("work");
    const restoreSpy = spyOn(anchor, "restore").mockResolvedValue({
      adjustedWindows: [sampleWindow],
    });

    await handleRestoreAnchor({
      anchor,
      dryRun: false,
      setState: (state) => {
        states.push(state);
      },
      verbose: true,
    });

    expect(restoreSpy).toHaveBeenCalledTimes(1);
    expect(states.some((state) => state.status === "dry_run")).toBe(false);

    const finalState = states.at(-1);
    expect(finalState?.status).toBe("success");
    if (finalState?.status === "success") {
      expect(finalState.verbose).toBe(true);
      expect(finalState.adjustedCount).toBe(1);
      expect(finalState.anchor).toBe(anchor);
    }
  });

  it("enters dry_run and skips restore when --dry-run is enabled", async () => {
    const states: RestoreState[] = [];
    const anchor = createSampleAnchor("work");
    const restoreSpy = spyOn(anchor, "restore").mockResolvedValue({
      adjustedWindows: [],
    });

    await handleRestoreAnchor({
      anchor,
      dryRun: true,
      setState: (state) => {
        states.push(state);
      },
      verbose: false,
    });

    expect(restoreSpy).not.toHaveBeenCalled();
    expect(states.at(-1)?.status).toBe("dry_run");
  });

  it("enters no_permission state when accessibility permission is denied", async () => {
    const states: RestoreState[] = [];

    await runRestore({
      deps: {
        checkPermission: mock(async () => false),
        getAnchor: mock(async () => createSampleAnchor()),
        getAnchors: mock(async () => []),
        getMonitors: mock(async () => [sampleMonitor]),
      },
      setState: (state) => {
        states.push(state);
      },
    });

    const finalState = states.at(-1);
    expect(finalState?.status).toBe("no_permission");
    expect(getRestoreExitCode(finalState!)).toBe(1);
  });

  it("enters no_anchors state when no matching anchors exist", async () => {
    const states: RestoreState[] = [];

    await runRestore({
      deps: {
        checkPermission: mock(async () => true),
        getAnchor: mock(async () => createSampleAnchor()),
        getAnchors: mock(async () => []),
        getMonitors: mock(async () => [sampleMonitor]),
      },
      setState: (state) => {
        states.push(state);
      },
    });

    const finalState = states.at(-1);
    expect(finalState?.status).toBe("no_anchors");
    expect(getRestoreExitCode(finalState!)).toBe(1);
  });
});

describe("command exit code helpers", () => {
  it("returns exit code 1 for save failure states and 0 for success/dry-run", () => {
    const anchor = createSampleAnchor();

    expect(getSaveExitCode({ status: "no_permission" })).toBe(1);
    expect(getSaveExitCode({ message: "disk full", status: "error" })).toBe(1);
    expect(getSaveExitCode({ anchor, status: "dry_run" })).toBe(0);
    expect(
      getSaveExitCode({
        anchor,
        isUpdate: false,
        status: "success",
        verbose: true,
      })
    ).toBe(0);
  });

  it("returns exit code 1 for list errors and 0 for summary/detailed", () => {
    const anchor = createSampleAnchor();

    expect(getListExitCode({ message: "not found", status: "error" })).toBe(1);
    expect(getListExitCode({ anchors: [anchor], status: "summary" })).toBe(0);
    expect(getListExitCode({ anchor, status: "detailed" })).toBe(0);
  });

  it("returns exit code 1 for restore failure states and 0 for success/dry-run", () => {
    const anchor = createSampleAnchor();

    expect(getRestoreExitCode({ status: "no_permission" })).toBe(1);
    expect(getRestoreExitCode({ status: "no_anchors" })).toBe(1);
    expect(
      getRestoreExitCode({ message: "restore failed", status: "error" })
    ).toBe(1);
    expect(getRestoreExitCode({ anchor, status: "dry_run" })).toBe(0);
    expect(
      getRestoreExitCode({
        adjustedCount: 0,
        anchor,
        status: "success",
        verbose: false,
      })
    ).toBe(0);
  });

  it("returns exit code 1 for remove failure states and 0 for success/cancelled", () => {
    expect(getRemoveExitCode({ status: "no_anchors" })).toBe(1);
    expect(getRemoveExitCode({ message: "missing", status: "error" })).toBe(1);
    expect(getRemoveExitCode({ name: "work", status: "success" })).toBe(0);
    expect(getRemoveExitCode({ status: "cancelled" })).toBe(0);
  });

  it("returns exit code 1 for permissions failure/check-only not_granted and 0 otherwise", () => {
    expect(
      getPermissionsExitCode({ checkOnly: true, status: "not_granted" })
    ).toBe(1);
    expect(
      getPermissionsExitCode({ checkOnly: false, status: "not_granted" })
    ).toBe(0);
    expect(getPermissionsExitCode({ status: "preferences_failed" })).toBe(1);
    expect(getPermissionsExitCode({ message: "failed", status: "error" })).toBe(
      1
    );
    expect(getPermissionsExitCode({ status: "granted" })).toBe(0);
    expect(getPermissionsExitCode({ status: "preferences_opened" })).toBe(0);
  });
});
