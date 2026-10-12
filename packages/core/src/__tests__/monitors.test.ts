import { describe, expect, it } from "bun:test";

import {
  getMonitorByCoordinates,
  hashAnchorMonitors,
  matchMonitors,
  toWindowCoordinates,
} from "../monitors.ts";
import type { AnchorMonitor } from "../monitors.ts";

describe("monitors", () => {
  it.each([
    { name: "above and right", x: 1728, appKitY: 720, expectedY: -1043 },
    { name: "below", x: 0, appKitY: -1440, expectedY: 1117 },
    { name: "left, top aligned", x: -2560, appKitY: -323, expectedY: 0 },
  ])(
    "converts $name screen bounds without changing saved monitor data",
    ({ name, x, appKitY, expectedY }) => {
      const monitors: AnchorMonitor[] = [
        {
          id: "1",
          name: "Laptop",
          isPrimary: true,
          x: 0,
          y: 0,
          width: 1728,
          height: 1117,
          scaleFactor: 2,
        },
        {
          id: "5",
          name,
          isPrimary: false,
          x,
          y: appKitY,
          width: 2560,
          height: 1440,
          scaleFactor: 1,
        },
      ];
      const original = structuredClone(monitors);
      const converted = toWindowCoordinates(monitors);
      expect(converted[0]?.y).toBe(0);
      expect(converted[1]).toEqual({ ...monitors[1]!, y: expectedY });
      expect(monitors).toEqual(original);
    }
  );

  it("handles no monitors", () => {
    expect(toWindowCoordinates([])).toEqual([]);
  });

  describe("hashAnchorMonitors", () => {
    it("should generate consistent hash for same monitor setup", () => {
      const monitors: AnchorMonitor[] = [
        {
          height: 1080,
          id: "monitor1",
          isPrimary: true,
          name: "Primary Monitor",
          scaleFactor: 1,
          width: 1920,
          x: 0,
          y: 0,
        },
        {
          height: 900,
          id: "monitor2",
          isPrimary: false,
          name: "Secondary Monitor",
          scaleFactor: 1,
          width: 1440,
          x: 1920,
          y: 0,
        },
      ];

      const hash1 = hashAnchorMonitors(monitors);
      const hash2 = hashAnchorMonitors(monitors);

      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[0-9a-f]+$/); // Should be hex string
    });

    it("should generate different hash for different monitor setups", () => {
      const monitors1: AnchorMonitor[] = [
        {
          height: 1080,
          id: "monitor1",
          isPrimary: true,
          name: "Primary Monitor",
          scaleFactor: 1,
          width: 1920,
          x: 0,
          y: 0,
        },
      ];

      const monitors2: AnchorMonitor[] = [
        {
          height: 1440,
          id: "monitor1",
          isPrimary: true,
          name: "Primary Monitor",
          scaleFactor: 1,
          width: 2560,
          x: 0,
          y: 0,
        },
      ];

      const hash1 = hashAnchorMonitors(monitors1);
      const hash2 = hashAnchorMonitors(monitors2);

      expect(hash1).not.toBe(hash2);
    });

    it("should generate same hash regardless of monitor order", () => {
      const monitors1 = [
        {
          height: 1080,
          id: "monitor1",
          isPrimary: true,
          name: "Primary",
          scaleFactor: 1,
          width: 1920,
          x: 0,
          y: 0,
        },
        {
          height: 900,
          id: "monitor2",
          isPrimary: false,
          name: "Secondary",
          scaleFactor: 1,
          width: 1440,
          x: 1920,
          y: 0,
        },
      ];

      const hash1 = hashAnchorMonitors(monitors1);
      const hash2 = hashAnchorMonitors(monitors1.toReversed());

      expect(hash1).toBe(hash2);
    });
  });

  describe("getMonitorByCoordinates", () => {
    const builtInDisplay: AnchorMonitor = {
      height: 1117,
      id: "1",
      isPrimary: true,
      name: "Built-in Retina Display",
      scaleFactor: 2,
      width: 1728,
      x: 0,
      y: 0,
    };

    const lgUltraFine: AnchorMonitor = {
      height: 1800,
      id: "2",
      isPrimary: false,
      name: "LG UltraFine",
      scaleFactor: 2,
      width: 3200,
      x: -3200,
      y: -683,
    };

    const monitors = [builtInDisplay, lgUltraFine];

    it("should return null for empty monitors array", () => {
      expect(getMonitorByCoordinates(100, 100, [])).toBeNull();
    });

    it("should find monitor when coordinates are inside bounds", () => {
      // Inside Built-in Retina Display
      expect(getMonitorByCoordinates(100, 100, monitors)).toBe(builtInDisplay);
      expect(getMonitorByCoordinates(0, 0, monitors)).toBe(builtInDisplay);
      expect(getMonitorByCoordinates(1000, 500, monitors)).toBe(builtInDisplay);

      // Inside LG UltraFine
      expect(getMonitorByCoordinates(-1907, 31, monitors)).toBe(lgUltraFine);
      expect(getMonitorByCoordinates(-3200, -683, monitors)).toBe(lgUltraFine);
      expect(getMonitorByCoordinates(-1, -100, monitors)).toBe(lgUltraFine);
    });

    it("should find closest monitor when coordinates are slightly outside bounds", () => {
      // Arc window at -3201, 31 - 1 pixel left of LG UltraFine
      // Should match LG UltraFine (1px away) not Built-in (3201px away)
      expect(getMonitorByCoordinates(-3201, 31, monitors)).toBe(lgUltraFine);
    });

    it("should find closest monitor for off-screen coordinates", () => {
      // Far to the left of LG UltraFine - should still match LG
      expect(getMonitorByCoordinates(-5000, 0, monitors)).toBe(lgUltraFine);

      // Far to the right of Built-in - should match Built-in
      expect(getMonitorByCoordinates(3000, 500, monitors)).toBe(builtInDisplay);

      // Above both monitors - should find closest by distance
      expect(getMonitorByCoordinates(-1600, -2000, monitors)).toBe(lgUltraFine);
    });

    it("should handle edge cases at monitor boundaries", () => {
      // Exactly at the right edge of LG UltraFine (x = -1, just before 0)
      expect(getMonitorByCoordinates(-1, 0, monitors)).toBe(lgUltraFine);

      // Exactly at left edge of Built-in (x = 0)
      expect(getMonitorByCoordinates(0, 100, monitors)).toBe(builtInDisplay);
    });
  });
});

describe("physical monitor matching", () => {
  const display: AnchorMonitor = {
    id: "5",
    uuid: "office",
    name: "LG QHD",
    x: 1728,
    y: 720,
    width: 2560,
    height: 1440,
    scaleFactor: 1,
    isPrimary: false,
  };
  it("matches a stable UUID despite resolution, arrangement, and display ID changes", () => {
    expect(
      matchMonitors(
        [display],
        [{ ...display, id: "2", width: 1920, x: 876, y: 1117 }]
      )
    ).toBe(true);
  });
  it("does not match a different physical display with the same model and reused ID", () => {
    expect(matchMonitors([display], [{ ...display, uuid: "other" }])).toBe(
      false
    );
  });
  it("distinguishes legacy LG QHD and UltraFine even when display IDs are reused", () => {
    const { uuid: _uuid, ...legacy } = display;
    expect(matchMonitors([legacy], [{ ...legacy, name: "LG UltraFine" }])).toBe(
      false
    );
    expect(
      matchMonitors([legacy], [{ ...display, id: "2", x: 876, y: 1117 }])
    ).toBe(true);
  });
  it("does not reuse one current display to match multiple saved displays", () => {
    expect(
      matchMonitors(
        [display, display],
        [display, { ...display, uuid: "other" }]
      )
    ).toBe(false);
  });
});
