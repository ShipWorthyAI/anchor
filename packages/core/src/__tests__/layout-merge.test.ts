import { describe, expect, it } from "bun:test";

import { Anchor } from "../anchors.ts";
import { mergeCapturedLayout } from "../layout-merge.ts";
import type { AnchorMonitor } from "../monitors.ts";
import type { AnchorWindow } from "../windows.ts";

function monitor(
  overrides: Partial<AnchorMonitor> & Pick<AnchorMonitor, "id" | "name">
): AnchorMonitor {
  return {
    height: 1440,
    isPrimary: false,
    scaleFactor: 2,
    width: 2560,
    x: 0,
    y: 0,
    ...overrides,
  };
}

function window(
  overrides: Partial<AnchorWindow> &
    Pick<AnchorWindow, "appName" | "title" | "monitorId">
): AnchorWindow {
  return {
    height: 600,
    id: overrides.title,
    isMaximized: false,
    isMinimized: false,
    isVisible: true,
    width: 800,
    x: 10,
    y: 20,
    ...overrides,
  };
}

const laptop = monitor({
  id: "1",
  uuid: "laptop",
  name: "Laptop",
  isPrimary: true,
});

describe("mergeCapturedLayout", () => {
  it("keeps every window for an app that is not open", () => {
    const slackGeneral = window({
      appName: "Slack",
      title: "General",
      monitorId: "1",
    });
    const slackRandom = window({
      appName: "Slack",
      title: "Random",
      monitorId: "1",
      x: 30,
    });
    const savedCursor = window({
      appName: "Cursor",
      title: "Old",
      monitorId: "1",
    });
    const currentCursor = window({
      appName: "Cursor",
      title: "Anchor",
      monitorId: "1",
      x: 80,
    });
    const saved = {
      monitors: [laptop],
      windows: [slackGeneral, slackRandom, savedCursor],
    };
    const current = { monitors: [laptop], windows: [currentCursor] };
    const savedSnapshot = structuredClone(saved);
    const currentSnapshot = structuredClone(current);

    const merged = mergeCapturedLayout(saved, current);

    expect(merged.windows).toEqual([slackGeneral, slackRandom, currentCursor]);
    expect(saved).toEqual(savedSnapshot);
    expect(current).toEqual(currentSnapshot);
  });

  it("replaces an open app's windows with the capture", () => {
    const docs = window({ appName: "Chrome", title: "Docs", monitorId: "1" });
    const savedMail = window({
      appName: "Chrome",
      title: "Mail",
      monitorId: "1",
      x: 1,
    });
    const currentMail = window({
      appName: "Chrome",
      title: "Mail",
      monitorId: "1",
      x: 50,
    });
    const calendar = window({
      appName: "Chrome",
      title: "Calendar",
      monitorId: "1",
    });

    const merged = mergeCapturedLayout(
      { monitors: [laptop], windows: [docs, savedMail] },
      { monitors: [laptop], windows: [currentMail, calendar] }
    );

    expect(merged.windows).toEqual([currentMail, calendar]);
  });

  it("appends windows for a newly opened app", () => {
    const slack = window({
      appName: "Slack",
      title: "General",
      monitorId: "1",
    });
    const cursor = window({
      appName: "Cursor",
      title: "Anchor",
      monitorId: "1",
    });

    const merged = mergeCapturedLayout(
      { monitors: [laptop], windows: [slack] },
      { monitors: [laptop], windows: [cursor] }
    );

    expect(merged.windows).toEqual([slack, cursor]);
  });

  it("keeps a closed app's display, remaps a matching display, and drops an unused display", () => {
    const savedLaptop = monitor({
      id: "1",
      uuid: "laptop",
      name: "Laptop",
      isPrimary: true,
    });
    const office = monitor({
      id: "9",
      uuid: "office",
      name: "Office",
      x: 1728,
    });
    const phantom = monitor({
      id: "3",
      uuid: "phantom",
      name: "Phantom",
      x: 4000,
    });
    const currentLaptop = monitor({
      id: "42",
      uuid: "laptop",
      name: "Laptop",
      isPrimary: true,
      x: 20,
    });
    const side = monitor({ id: "8", uuid: "side", name: "Side", x: 1800 });
    const slack = window({
      appName: "Slack",
      title: "General",
      monitorId: "9",
    });
    const notes = window({
      appName: "Notes",
      title: "Scratch",
      monitorId: "1",
    });
    const oldChrome = window({
      appName: "Chrome",
      title: "Old",
      monitorId: "3",
    });
    const chrome = window({
      appName: "Chrome",
      title: "Inbox",
      monitorId: "42",
    });

    const merged = mergeCapturedLayout(
      {
        monitors: [savedLaptop, office, phantom],
        windows: [slack, notes, oldChrome],
      },
      { monitors: [currentLaptop, side], windows: [chrome] }
    );

    expect(merged.windows).toEqual([
      slack,
      { ...notes, monitorId: "42" },
      chrome,
    ]);
    expect(merged.monitors).toEqual([currentLaptop, side, office]);
  });

  it("does not treat a different physical display as the same monitor when the id is reused", () => {
    const savedOffice = monitor({
      id: "5",
      uuid: "office",
      name: "LG",
      scaleFactor: 1,
    });
    const currentOther = monitor({
      id: "5",
      uuid: "other",
      name: "LG",
      scaleFactor: 1,
    });
    const slack = window({
      appName: "Slack",
      title: "General",
      monitorId: "5",
    });
    const cursor = window({
      appName: "Cursor",
      title: "Anchor",
      monitorId: "5",
    });

    const merged = mergeCapturedLayout(
      { monitors: [savedOffice], windows: [slack] },
      { monitors: [currentOther], windows: [cursor] }
    );

    expect(merged.windows[0]?.monitorId).toBe("5");
    expect(merged.monitors).toEqual([currentOther, savedOffice]);
  });

  it("matches a legacy display by its saved traits and gives each saved display its own current display", () => {
    const savedLeft = monitor({
      id: "old-left",
      name: "LG",
      scaleFactor: 1,
      x: 0,
    });
    const savedRight = monitor({
      id: "old-right",
      name: "LG",
      scaleFactor: 1,
      x: 2560,
    });
    const currentLeft = monitor({
      id: "new-left",
      name: "LG",
      scaleFactor: 1,
      x: 0,
    });
    const currentRight = monitor({
      id: "new-right",
      name: "LG",
      scaleFactor: 1,
      x: 2560,
    });
    const left = window({
      appName: "Slack",
      title: "Left",
      monitorId: "old-left",
    });
    const right = window({
      appName: "Slack",
      title: "Right",
      monitorId: "old-right",
    });

    const merged = mergeCapturedLayout(
      { monitors: [savedLeft, savedRight], windows: [left, right] },
      { monitors: [currentLeft, currentRight], windows: [] }
    );

    expect(merged.windows.map((item) => [item.title, item.monitorId])).toEqual([
      ["Left", "new-left"],
      ["Right", "new-right"],
    ]);
    expect(merged.monitors).toEqual([currentLeft, currentRight]);
  });

  it("lets a stable UUID claim its display before a legacy fallback", () => {
    const legacy = monitor({
      id: "legacy",
      name: "LG",
      scaleFactor: 1,
    });
    const office = monitor({
      id: "office-old",
      uuid: "office",
      name: "LG",
      scaleFactor: 1,
    });
    const currentOffice = monitor({
      id: "office-new",
      uuid: "office",
      name: "LG",
      scaleFactor: 1,
      x: 10,
    });
    const onLegacy = window({
      appName: "Slack",
      title: "Legacy",
      monitorId: "legacy",
    });
    const onOffice = window({
      appName: "Slack",
      title: "Office",
      monitorId: "office-old",
    });

    const merged = mergeCapturedLayout(
      { monitors: [legacy, office], windows: [onLegacy, onOffice] },
      { monitors: [currentOffice], windows: [] }
    );

    expect(merged.windows.map((item) => [item.title, item.monitorId])).toEqual([
      ["Legacy", "legacy"],
      ["Office", "office-new"],
    ]);
    expect(merged.monitors.map((item) => item.id)).toEqual([
      "office-new",
      "legacy",
    ]);
  });

  it("stores the merged layout on the anchor without changing its timestamp", () => {
    const timestamp = new Date("2024-01-01T00:00:00Z");
    const currentLaptop = monitor({
      id: "7",
      uuid: "laptop",
      name: "Laptop",
      isPrimary: true,
      x: 12,
    });
    const slack = window({
      appName: "Slack",
      title: "General",
      monitorId: "1",
    });
    const chrome = window({
      appName: "Chrome",
      title: "Old",
      monitorId: "1",
    });
    const currentChrome = window({
      appName: "Chrome",
      title: "New",
      monitorId: "7",
      x: 40,
    });
    const anchor = new Anchor({
      monitors: [laptop],
      name: "Desk",
      timestamp,
      windows: [slack, chrome],
    });

    anchor.applyCapturedLayout([currentLaptop], [currentChrome]);

    expect(anchor.timestamp).toEqual(timestamp);
    expect(anchor.windows).toEqual([
      { ...slack, monitorId: "7" },
      currentChrome,
    ]);
    expect(anchor.monitors).toEqual([currentLaptop]);
  });
});
