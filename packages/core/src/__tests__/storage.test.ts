import * as os from "node:os";
import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { list, load, remove, save } from "../storage.ts";
import type { LayoutAnchor, MonitorAnchor, WindowAnchor } from "../types.ts";

// Mock fs-extra
vi.mock("fs-extra", async (importOriginal) => ({
  ...(await importOriginal()),

  default: {
    ensureDir: vi.fn(),
    writeJSON: vi.fn(),
    readJSON: vi.fn(),
    pathExists: vi.fn(),
    readdir: vi.fn(),
    remove: vi.fn(),
  },
}));

// Mock os.homedir
vi.mock("node:os", async (importOriginal) => ({
  ...(await importOriginal()),
  homedir: vi.fn(),
}));

// Sample test data
const sampleMonitor: MonitorAnchor = {
  id: "monitor1",
  name: "Main Display",
  width: 1920,
  height: 1080,
  x: 0,
  y: 0,
  isPrimary: true,
  scaleFactor: 1,
};

const sampleWindow: WindowAnchor = {
  id: "window1",
  title: "Test Window",
  appName: "TestApp",
  x: 100,
  y: 100,
  width: 800,
  height: 600,
  isMinimized: false,
  isMaximized: false,
  isVisible: true,
  monitorId: "monitor1",
};

const sampleLayout: LayoutAnchor = {
  id: "layout1",
  name: "test-layout",
  timestamp: new Date("2024-01-01T12:00:00Z"),
  monitors: [sampleMonitor],
  windows: [sampleWindow],
  monitorHash: "abc123",
};

const mockHomeDirPath = "/mock/home";

describe("storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(os.homedir).mockReturnValue(mockHomeDirPath);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("save", () => {
    it("should save a layout state to disk", async () => {
      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      vi.mocked(fs.writeJSON).mockResolvedValue(undefined);

      await save(sampleLayout);

      expect(fs.ensureDir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`
      );
      expect(fs.writeJSON).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`,
        {
          ...sampleLayout,
          timestamp: "2024-01-01T12:00:00.000Z",
        },
        { spaces: 2 }
      );
    });

    it("should generate auto name if layout name is empty", async () => {
      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      vi.mocked(fs.writeJSON).mockResolvedValue(undefined);

      const layoutWithoutName = { ...sampleLayout, name: "" };
      await save(layoutWithoutName);

      expect(fs.writeJSON).toHaveBeenCalledWith(
        expect.stringMatching(
          new RegExp(`${mockHomeDirPath}/.anchor/states/.+\\.json`)
        ),
        expect.objectContaining({
          name: expect.stringMatching(/^\d{8}T\d{6}__abc123$/),
        }),
        { spaces: 2 }
      );
    });

    it("should handle file system errors", async () => {
      vi.mocked(fs.ensureDir).mockRejectedValue(new Error("Permission denied"));

      await expect(save(sampleLayout)).rejects.toThrow("Permission denied");
    });
  });

  describe("load", () => {
    it("should load a layout state from disk", async () => {
      const jsonData = {
        ...sampleLayout,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(true);
      vi.mocked(fs.readJSON).mockResolvedValue(jsonData);

      const result = await load("test-layout");

      expect(fs.pathExists).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
      expect(fs.readJSON).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
      expect(result).toEqual(sampleLayout);
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it("should throw error if layout state does not exist", async () => {
      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(false);

      await expect(load("non-existent")).rejects.toThrow(
        "Layout state 'non-existent' not found"
      );
    });

    it("should handle invalid JSON data", async () => {
      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(true);
      vi.mocked(fs.readJSON).mockResolvedValue({ invalid: "data" });

      await expect(load("invalid-layout")).rejects.toThrow();
    });
  });

  describe("list", () => {
    it("should list all layout states without filter", async () => {
      const layout1JSON = {
        ...sampleLayout,
        name: "layout1",
        timestamp: "2024-01-01T12:00:00.000Z",
      };
      const layout2JSON = {
        ...sampleLayout,
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
        monitorHash: "xyz789",
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);

      // @ts-expect-error
      vi.mocked(fs.readdir).mockResolvedValue([
        "layout1.json",
        "layout2.json",
        "other.txt",
      ]);
      vi.mocked(fs.readJSON).mockResolvedValueOnce(layout1JSON);
      vi.mocked(fs.readJSON).mockResolvedValueOnce(layout2JSON);

      const result = await list();

      expect(fs.ensureDir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`
      );
      expect(fs.readdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`
      );
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe("layout2"); // Newer first
      expect(result[1].name).toBe("layout1");
    });

    it("should list layout states filtered by monitor hash", async () => {
      const layout1JSON = {
        ...sampleLayout,
        name: "layout1",
        timestamp: "2024-01-01T12:00:00.000Z",
        monitorHash: "abc123",
      };
      const layout2JSON = {
        ...sampleLayout,
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
        monitorHash: "xyz789",
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      // @ts-expect-error
      vi.mocked(fs.readdir).mockResolvedValue(["layout1.json", "layout2.json"]);
      vi.mocked(fs.readJSON)
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await list({ monitorHash: "abc123" });

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("layout1");
    });

    it("should skip invalid files and log warnings", async () => {
      const validLayout = {
        ...sampleLayout,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      // @ts-expect-error
      vi.mocked(fs.readdir).mockResolvedValue(["valid.json", "invalid.json"]);
      vi.mocked(fs.readJSON)
        .mockResolvedValueOnce(validLayout)
        .mockRejectedValueOnce(new Error("Invalid JSON"));

      const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const result = await list();

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("test-layout");
      expect(consoleSpy).toHaveBeenCalledWith(
        "Skipping invalid layout file: invalid.json",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });

    it("should return empty array when no files exist", async () => {
      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      // @ts-expect-error
      vi.mocked(fs.readdir).mockResolvedValue([]);

      const result = await list();

      expect(result).toEqual([]);
    });
  });

  describe("remove", () => {
    it("should remove a layout state from disk", async () => {
      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(true);
      vi.mocked(fs.remove).mockResolvedValue(undefined);

      await remove("test-layout");

      expect(fs.pathExists).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
      expect(fs.remove).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
    });

    it("should throw error if layout state does not exist", async () => {
      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(false);

      await expect(remove("non-existent")).rejects.toThrow(
        "Layout state 'non-existent' not found"
      );

      expect(fs.remove).not.toHaveBeenCalled();
    });

    it("should handle file system errors during removal", async () => {
      // @ts-expect-error
      vi.mocked(fs.pathExists).mockResolvedValue(true);
      vi.mocked(fs.remove).mockRejectedValue(new Error("Permission denied"));

      await expect(remove("test-layout")).rejects.toThrow("Permission denied");
    });
  });

  describe("edge cases", () => {
    it("should handle layout with missing timestamp", async () => {
      const layoutWithoutTimestamp = {
        ...sampleLayout,
        // biome-ignore lint/suspicious/noExplicitAny: override for testing
        timestamp: undefined as any,
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      vi.mocked(fs.writeJSON).mockResolvedValue(undefined);

      await expect(save(layoutWithoutTimestamp)).rejects.toThrow();
    });

    it("should handle layout with invalid monitor data", async () => {
      const layoutWithInvalidMonitor = {
        ...sampleLayout,
        // biome-ignore lint/suspicious/noExplicitAny: override for testing
        monitors: [{ ...sampleMonitor, width: "invalid" as any }],
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      vi.mocked(fs.writeJSON).mockResolvedValue(undefined);

      await expect(save(layoutWithInvalidMonitor)).rejects.toThrow();
    });

    it("should handle layout with invalid window data", async () => {
      const layoutWithInvalidWindow = {
        ...sampleLayout,
        // biome-ignore lint/suspicious/noExplicitAny: override for testing
        windows: [{ ...sampleWindow, x: "invalid" as any }],
      };

      vi.mocked(fs.ensureDir).mockResolvedValue(undefined);
      vi.mocked(fs.writeJSON).mockResolvedValue(undefined);

      await expect(save(layoutWithInvalidWindow)).rejects.toThrow();
    });
  });
});
