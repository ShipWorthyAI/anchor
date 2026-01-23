import { describe, expect, it } from "bun:test";

import type { AnchorMonitor } from "../types.ts";
import { clampBounds } from "../utils.ts";

describe("utils", () => {
  describe("clampBounds", () => {
    const monitor: AnchorMonitor = {
      id: "monitor1",
      name: "Test Monitor",
      width: 1920,
      height: 1080,
      x: 0,
      y: 0,
      isPrimary: true,
      scaleFactor: 1,
    };

    it("should not change bounds that are already within monitor", () => {
      const window = { x: 100, y: 100, width: 800, height: 600 };
      const clamped = clampBounds(window, monitor);

      expect(clamped).toEqual(window);
    });

    it("should clamp position when window is outside monitor bounds", () => {
      const window = { x: -100, y: -100, width: 800, height: 600 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(0);
      expect(clamped.width).toBe(800);
      expect(clamped.height).toBe(600);
    });

    it("should clamp position when window extends beyond monitor", () => {
      const window = { x: 1500, y: 800, width: 800, height: 600 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(1120); // 1920 - 800
      expect(clamped.y).toBe(480); // 1080 - 600
      expect(clamped.width).toBe(800);
      expect(clamped.height).toBe(600);
    });

    it("should clamp size when window is larger than monitor", () => {
      const window = { x: 0, y: 0, width: 2500, height: 1500 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(0);
      expect(clamped.width).toBe(1920);
      expect(clamped.height).toBe(1080);
    });

    it("should enforce minimum window size", () => {
      const window = { x: 100, y: 100, width: 50, height: 25 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(100);
      expect(clamped.y).toBe(100);
      expect(clamped.width).toBe(100); // Minimum width
      expect(clamped.height).toBe(50); // Minimum height
    });

    it("should handle monitor with offset position", () => {
      const offsetMonitor: AnchorMonitor = {
        ...monitor,
        x: 1920,
        y: 100,
      };

      const window = { x: 1800, y: 50, width: 200, height: 150 };
      const clamped = clampBounds(window, offsetMonitor);

      expect(clamped.x).toBe(1920); // Clamped to monitor's left edge
      expect(clamped.y).toBe(100); // Clamped to monitor's top edge
      expect(clamped.width).toBe(200);
      expect(clamped.height).toBe(150);
    });
  });
});
