import { describe, expect, it } from "vitest";
import { hashMonitorAnchors } from "../monitors.ts";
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
});
