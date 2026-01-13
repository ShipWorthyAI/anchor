import { describe, expect, it } from "vitest";
import {
  getMonitorAnchorByCoordinates,
  hashMonitorAnchors,
} from "../monitors.ts";
import type { MonitorAnchor } from "../types.ts";

describe("monitors", () => {
  describe("hashMonitorAnchors", () => {
    it("should generate consistent hash for same monitor setup", () => {
      const monitors: MonitorAnchor[] = [
        {
          id: "monitor1",
          name: "Primary Monitor",
          width: 1920,
          height: 1080,
          x: 0,
          y: 0,
          isPrimary: true,
          scaleFactor: 1,
        },
        {
          id: "monitor2",
          name: "Secondary Monitor",
          width: 1440,
          height: 900,
          x: 1920,
          y: 0,
          isPrimary: false,
          scaleFactor: 1,
        },
      ];

      const hash1 = hashMonitorAnchors(monitors);
      const hash2 = hashMonitorAnchors(monitors);

      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[0-9a-f]+$/); // Should be hex string
    });

    it("should generate different hash for different monitor setups", () => {
      const monitors1: MonitorAnchor[] = [
        {
          id: "monitor1",
          name: "Primary Monitor",
          width: 1920,
          height: 1080,
          x: 0,
          y: 0,
          isPrimary: true,
          scaleFactor: 1,
        },
      ];

      const monitors2: MonitorAnchor[] = [
        {
          id: "monitor1",
          name: "Primary Monitor",
          width: 2560,
          height: 1440,
          x: 0,
          y: 0,
          isPrimary: true,
          scaleFactor: 1,
        },
      ];

      const hash1 = hashMonitorAnchors(monitors1);
      const hash2 = hashMonitorAnchors(monitors2);

      expect(hash1).not.toBe(hash2);
    });

    it("should generate same hash regardless of monitor order", () => {
      const monitors1: MonitorAnchor[] = [
        {
          id: "monitor1",
          name: "Primary",
          width: 1920,
          height: 1080,
          x: 0,
          y: 0,
          isPrimary: true,
          scaleFactor: 1,
        },
        {
          id: "monitor2",
          name: "Secondary",
          width: 1440,
          height: 900,
          x: 1920,
          y: 0,
          isPrimary: false,
          scaleFactor: 1,
        },
      ];

      const monitors2: MonitorAnchor[] = [monitors1[1], monitors1[0]]; // Reversed order

      const hash1 = hashMonitorAnchors(monitors1);
      const hash2 = hashMonitorAnchors(monitors2);

      expect(hash1).toBe(hash2);
    });
  });

  describe("getMonitorAnchorByCoordinates", () => {
    const builtInDisplay: MonitorAnchor = {
      id: "1",
      name: "Built-in Retina Display",
      width: 1728,
      height: 1117,
      x: 0,
      y: 0,
      isPrimary: true,
      scaleFactor: 2,
    };

    const lgUltraFine: MonitorAnchor = {
      id: "2",
      name: "LG UltraFine",
      width: 3200,
      height: 1800,
      x: -3200,
      y: -683,
      isPrimary: false,
      scaleFactor: 2,
    };

    const monitors = [builtInDisplay, lgUltraFine];

    it("should return null for empty monitors array", () => {
      expect(getMonitorAnchorByCoordinates(100, 100, [])).toBeNull();
    });

    it("should find monitor when coordinates are inside bounds", () => {
      // Inside Built-in Retina Display
      expect(getMonitorAnchorByCoordinates(100, 100, monitors)).toBe(
        builtInDisplay
      );
      expect(getMonitorAnchorByCoordinates(0, 0, monitors)).toBe(
        builtInDisplay
      );
      expect(getMonitorAnchorByCoordinates(1000, 500, monitors)).toBe(
        builtInDisplay
      );

      // Inside LG UltraFine
      expect(getMonitorAnchorByCoordinates(-1907, 31, monitors)).toBe(
        lgUltraFine
      );
      expect(getMonitorAnchorByCoordinates(-3200, -683, monitors)).toBe(
        lgUltraFine
      );
      expect(getMonitorAnchorByCoordinates(-1, -100, monitors)).toBe(
        lgUltraFine
      );
    });

    it("should find closest monitor when coordinates are slightly outside bounds", () => {
      // Arc window at -3201, 31 - 1 pixel left of LG UltraFine
      // Should match LG UltraFine (1px away) not Built-in (3201px away)
      expect(getMonitorAnchorByCoordinates(-3201, 31, monitors)).toBe(
        lgUltraFine
      );
    });

    it("should find closest monitor for off-screen coordinates", () => {
      // Far to the left of LG UltraFine - should still match LG
      expect(getMonitorAnchorByCoordinates(-5000, 0, monitors)).toBe(
        lgUltraFine
      );

      // Far to the right of Built-in - should match Built-in
      expect(getMonitorAnchorByCoordinates(3000, 500, monitors)).toBe(
        builtInDisplay
      );

      // Above both monitors - should find closest by distance
      expect(getMonitorAnchorByCoordinates(-1600, -2000, monitors)).toBe(
        lgUltraFine
      );
    });

    it("should handle edge cases at monitor boundaries", () => {
      // Exactly at the right edge of LG UltraFine (x = -1, just before 0)
      expect(getMonitorAnchorByCoordinates(-1, 0, monitors)).toBe(lgUltraFine);

      // Exactly at left edge of Built-in (x = 0)
      expect(getMonitorAnchorByCoordinates(0, 100, monitors)).toBe(
        builtInDisplay
      );
    });
  });
});
