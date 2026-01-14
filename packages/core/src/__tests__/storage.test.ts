import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { list, load, remove, save } from "../storage.ts";
import type { LayoutAnchor, MonitorAnchor, WindowAnchor } from "../types.ts";

// Mock node:fs/promises
const mockMkdir = mock<() => Promise<void>>(() => Promise.resolve());
const mockReaddir = mock<() => Promise<string[]>>(() => Promise.resolve([]));
const mockUnlink = mock<() => Promise<void>>(() => Promise.resolve());

mock.module("node:fs/promises", () => ({
  mkdir: mockMkdir,
  readdir: mockReaddir,
  unlink: mockUnlink,
}));

// Mock os.homedir
const mockHomedir = mock(() => "/mock/home");
mock.module("node:os", () => ({
  homedir: mockHomedir,
}));

// Mock Bun.file and Bun.write
const mockFileExists = mock<() => Promise<boolean>>(() =>
  Promise.resolve(false)
);
// biome-ignore lint/suspicious/noExplicitAny: mock return type
const mockFileJson = mock<() => Promise<any>>(() => Promise.resolve({}));
const mockBunWrite = mock<() => Promise<number>>(() => Promise.resolve(0));

// Store mock file for inspection
let lastWrittenPath = "";
let lastWrittenContent = "";

// Override Bun globals
Bun.file = mock((path: string) => ({
  exists: mockFileExists,
  json: mockFileJson,
  path,
  // biome-ignore lint/suspicious/noExplicitAny: mock return type
})) as any;

Bun.write = mock((path: string | URL, content: string) => {
  lastWrittenPath = path.toString();
  lastWrittenContent = content;
  return mockBunWrite();
  // biome-ignore lint/suspicious/noExplicitAny: mock return type
}) as any;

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
  name: "test-layout",
  timestamp: new Date("2024-01-01T12:00:00Z"),
  monitors: [sampleMonitor],
  windows: [sampleWindow],
};

const mockHomeDirPath = "/mock/home";

describe("storage", () => {
  beforeEach(() => {
    mockMkdir.mockClear();
    mockReaddir.mockClear();
    mockUnlink.mockClear();
    mockFileExists.mockClear();
    mockFileJson.mockClear();
    mockBunWrite.mockClear();
    mockHomedir.mockReturnValue(mockHomeDirPath);
    lastWrittenPath = "";
    lastWrittenContent = "";
  });

  afterEach(() => {
    mockMkdir.mockReset();
    mockReaddir.mockReset();
    mockUnlink.mockReset();
    mockFileExists.mockReset();
    mockFileJson.mockReset();
    mockBunWrite.mockReset();
  });

  describe("save", () => {
    it("should save a layout state to disk", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await save(sampleLayout);

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`,
        { recursive: true }
      );
      expect(lastWrittenPath).toBe(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
      const writtenData = JSON.parse(lastWrittenContent);
      expect(writtenData).toEqual({
        ...sampleLayout,
        timestamp: "2024-01-01T12:00:00.000Z",
      });
    });

    it("should generate auto name if layout name is empty", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      const layoutWithoutName = { ...sampleLayout, name: "" };
      await save(layoutWithoutName);

      expect(lastWrittenPath).toMatch(
        new RegExp(`${mockHomeDirPath}/.anchor/states/.+\\.json`)
      );
      const writtenData = JSON.parse(lastWrittenContent);
      expect(writtenData.name).toMatch(/^\d{8}_f8dedd8$/);
    });

    it("should handle file system errors", async () => {
      mockMkdir.mockRejectedValue(new Error("Permission denied"));

      await expect(save(sampleLayout)).rejects.toThrow("Permission denied");
    });
  });

  describe("load", () => {
    it("should load a layout state from disk", async () => {
      const jsonData = {
        ...sampleLayout,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockFileExists.mockResolvedValue(true);
      mockFileJson.mockResolvedValue(jsonData);

      const result = await load("test-layout");

      expect(mockFileExists).toHaveBeenCalled();
      expect(mockFileJson).toHaveBeenCalled();
      expect(result).toEqual(sampleLayout);
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it("should throw error if layout state does not exist", async () => {
      mockFileExists.mockResolvedValue(false);

      await expect(load("non-existent")).rejects.toThrow(
        "Layout state 'non-existent' not found"
      );
    });

    it("should handle invalid JSON data", async () => {
      mockFileExists.mockResolvedValue(true);
      mockFileJson.mockResolvedValue({ invalid: "data" });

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

      mockMkdir.mockResolvedValue(undefined);

      mockReaddir.mockResolvedValue([
        "layout1.json",
        "layout2.json",
        "other.txt",
      ]);
      mockFileJson
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await list();

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`,
        { recursive: true }
      );
      expect(mockReaddir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states`
      );
      expect(result).toHaveLength(2);
      expect(result[0]?.name).toBe("layout2"); // Newer first
      expect(result[1]?.name).toBe("layout1");
    });

    it("should list layout states filtered by monitor hash", async () => {
      const layout1JSON = {
        ...sampleLayout,
        name: "layout1",
        timestamp: "2024-01-01T12:00:00.000Z",
      };
      const layout2JSON = {
        ...sampleLayout,
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue(undefined);
      mockReaddir.mockResolvedValue(["layout1.json", "layout2.json"]);
      mockFileJson
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await list({ monitors: [sampleMonitor] });

      expect(result).toHaveLength(2);
      expect(result[0]?.name).toBe("layout2");
    });

    it("should skip invalid files and log warnings", async () => {
      const validLayout = {
        ...sampleLayout,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue(undefined);
      mockReaddir.mockResolvedValue(["valid.json", "invalid.json"]);
      mockFileJson
        .mockResolvedValueOnce(validLayout)
        .mockRejectedValueOnce(new Error("Invalid JSON"));

      const consoleSpy = spyOn(console, "warn").mockImplementation(() => {});

      const result = await list();

      expect(result).toHaveLength(1);
      expect(result[0]?.name).toBe("test-layout");
      expect(consoleSpy).toHaveBeenCalledWith(
        "Skipping invalid layout file: invalid.json",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });

    it("should return empty array when no files exist", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockReaddir.mockResolvedValue([]);

      const result = await list();

      expect(result).toEqual([]);
    });
  });

  describe("remove", () => {
    it("should remove a layout state from disk", async () => {
      mockFileExists.mockResolvedValue(true);
      mockUnlink.mockResolvedValue(undefined);

      await remove("test-layout");

      expect(mockFileExists).toHaveBeenCalled();
      expect(mockUnlink).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/states/test-layout.json`
      );
    });

    it("should throw error if layout state does not exist", async () => {
      mockFileExists.mockResolvedValue(false);

      await expect(remove("non-existent")).rejects.toThrow(
        "Layout state 'non-existent' not found"
      );

      expect(mockUnlink).not.toHaveBeenCalled();
    });

    it("should handle file system errors during removal", async () => {
      mockFileExists.mockResolvedValue(true);
      mockUnlink.mockRejectedValue(new Error("Permission denied"));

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

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await expect(save(layoutWithoutTimestamp)).rejects.toThrow();
    });

    it("should handle layout with invalid monitor data", async () => {
      const layoutWithInvalidMonitor = {
        ...sampleLayout,
        // biome-ignore lint/suspicious/noExplicitAny: override for testing
        monitors: [{ ...sampleMonitor, width: "invalid" as any }],
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await expect(save(layoutWithInvalidMonitor)).rejects.toThrow();
    });

    it("should handle layout with invalid window data", async () => {
      const layoutWithInvalidWindow = {
        ...sampleLayout,
        // biome-ignore lint/suspicious/noExplicitAny: override for testing
        windows: [{ ...sampleWindow, x: "invalid" as any }],
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await expect(save(layoutWithInvalidWindow)).rejects.toThrow();
    });
  });
});
