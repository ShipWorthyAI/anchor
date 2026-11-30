import { describe, expect, it } from "bun:test";

import type { AnchorMonitor } from "../monitors.ts";
import { clampBounds, parseCSVLine } from "../utils.ts";

describe("utils", () => {
  describe("clampBounds", () => {
    const monitor: AnchorMonitor = {
      height: 1080,
      id: "monitor1",
      isPrimary: true,
      name: "Test Monitor",
      scaleFactor: 1,
      width: 1920,
      x: 0,
      y: 0,
    };

    it("should not change bounds that are already within monitor", () => {
      const window = { height: 600, width: 800, x: 100, y: 100 };
      const clamped = clampBounds(window, monitor);

      expect(clamped).toEqual(window);
    });

    it("should clamp position when window is outside monitor bounds", () => {
      const window = { height: 600, width: 800, x: -100, y: -100 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(0);
      expect(clamped.width).toBe(800);
      expect(clamped.height).toBe(600);
    });

    it("should clamp position when window extends beyond monitor", () => {
      const window = { height: 600, width: 800, x: 1500, y: 800 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(1120); // 1920 - 800
      expect(clamped.y).toBe(480); // 1080 - 600
      expect(clamped.width).toBe(800);
      expect(clamped.height).toBe(600);
    });

    it("should clamp size when window is larger than monitor", () => {
      const window = { height: 1500, width: 2500, x: 0, y: 0 };
      const clamped = clampBounds(window, monitor);

      expect(clamped.x).toBe(0);
      expect(clamped.y).toBe(0);
      expect(clamped.width).toBe(1920);
      expect(clamped.height).toBe(1080);
    });

    it("should enforce minimum window size", () => {
      const window = { height: 25, width: 50, x: 100, y: 100 };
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

      const window = { height: 150, width: 200, x: 1800, y: 50 };
      const clamped = clampBounds(window, offsetMonitor);

      expect(clamped.x).toBe(1920); // Clamped to monitor's left edge
      expect(clamped.y).toBe(100); // Clamped to monitor's top edge
      expect(clamped.width).toBe(200);
      expect(clamped.height).toBe(150);
    });
  });

  describe("parseCSVLine", () => {
    it("parses quoted fields with commas and escaped quotes", () => {
      expect(
        parseCSVLine('"App, Inc.", 123, "Say \\"hello\\", world", 10, 20')
      ).toEqual(["App, Inc.", "123", 'Say "hello", world', "10", "20"]);
    });

    it("unescapes escaped backslashes without swallowing closing quotes", () => {
      expect(
        parseCSVLine('"App", 123, "C:\\\\Users\\\\dev\\\\", 10, 20')
      ).toEqual(["App", "123", "C:\\Users\\dev\\", "10", "20"]);
    });

    it("handles mixed escaped backslashes and quotes", () => {
      expect(
        parseCSVLine('"App", 123, "quote \\\\\\"test\\\\\\"", 10, 20')
      ).toEqual(["App", "123", 'quote \\"test\\"', "10", "20"]);
    });
  });
});
