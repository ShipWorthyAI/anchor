/** biome-ignore-all lint/suspicious/noExplicitAny: mock return types */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { Anchor, getAnchor, getAnchors } from "../anchors.ts";
import type { AnchorMonitor, AnchorWindow } from "../types.ts";

// Mock node:fs/promises
const mockMkdir = mock<() => Promise<void>>(() => Promise.resolve());

mock.module("node:fs/promises", () => ({
  mkdir: mockMkdir,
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
const mockFileJson = mock<() => Promise<any>>(() => Promise.resolve({}));
const mockBunWrite = mock<() => Promise<number>>(() => Promise.resolve(0));
const mockBunDelete = mock<() => Promise<void>>(() => Promise.resolve());

// Store mock file for inspection
let lastWrittenPath = "";
let lastWrittenContent = "";

// Helper to create an async iterable from an array
function createAsyncIterable<T>(items: T[]): AsyncIterableIterator<T> {
  let index = 0;
  return {
    [Symbol.asyncIterator]() {
      return this;
    },
    async next(): Promise<IteratorResult<T>> {
      if (index < items.length) {
        return { value: items[index++]!, done: false };
      }
      return { value: undefined, done: true } as IteratorResult<T>;
    },
  };
}

const mockBunGlobScan = mock<() => AsyncIterableIterator<string>>(() =>
  createAsyncIterable([])
);
// Override Bun globals
Bun.Glob = mock(() => ({
  scan: mockBunGlobScan,
})) as any;

// Override Bun globals
Bun.file = mock((path: string) => ({
  exists: mockFileExists,
  json: mockFileJson,
  path,
  delete: mockBunDelete,
})) as any;

Bun.write = mock((path: string | URL, content: string) => {
  lastWrittenPath = path.toString();
  lastWrittenContent = content;
  return mockBunWrite();
}) as any;

// Sample test data
const sampleMonitor: AnchorMonitor = {
  id: "monitor1",
  name: "Main Display",
  width: 1920,
  height: 1080,
  x: 0,
  y: 0,
  isPrimary: true,
  scaleFactor: 1,
};

const sampleWindow: AnchorWindow = {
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

const sampleAnchor = new Anchor({
  name: "test-anchor",
  timestamp: new Date("2024-01-01T12:00:00Z"),
  monitors: [sampleMonitor],
  windows: [sampleWindow],
});

const mockHomeDirPath = "/mock/home";

describe("anchors", () => {
  beforeEach(() => {
    mockMkdir.mockClear();
    mockBunGlobScan.mockClear();
    mockFileExists.mockClear();
    mockFileJson.mockClear();
    mockBunWrite.mockClear();
    mockBunDelete.mockClear();
    mockHomedir.mockReturnValue(mockHomeDirPath);
    lastWrittenPath = "";
    lastWrittenContent = "";
  });

  afterEach(() => {
    mockMkdir.mockReset();
    mockBunGlobScan.mockReset();
    mockFileExists.mockReset();
    mockFileJson.mockReset();
    mockBunWrite.mockReset();
    mockBunDelete.mockReset();
  });

  describe("save", () => {
    it("should save a anchor to disk", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await sampleAnchor.save();

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors`,
        { recursive: true }
      );
      expect(lastWrittenPath).toBe(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
      const writtenData = JSON.parse(lastWrittenContent);
      const { id: _id, ...expectedConfig } = sampleAnchor.config;
      expect(writtenData).toEqual({
        ...expectedConfig,
        timestamp: "2024-01-01T12:00:00.000Z",
      });
    });

    it("should generate auto name if layout name is empty", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      const layoutWithoutName = new Anchor({
        ...sampleAnchor.config,
        name: "",
      });
      await layoutWithoutName.save();

      expect(lastWrittenPath).toMatch(
        new RegExp(`${mockHomeDirPath}/.anchor/anchors/.+\\.json`)
      );
      const writtenData = JSON.parse(lastWrittenContent);
      expect(writtenData.name).toMatch(/^\d{8}_f8dedd8$/);
    });

    it("should handle file system errors", async () => {
      mockMkdir.mockRejectedValue(new Error("Permission denied"));

      await expect(sampleAnchor.save()).rejects.toThrow("Permission denied");
    });
  });

  describe("load", () => {
    it("should load a anchor from disk", async () => {
      const jsonData = {
        ...sampleAnchor.config,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockFileExists.mockResolvedValue(true);
      mockFileJson.mockResolvedValue(jsonData);

      const result = await getAnchor("test-anchor");

      expect(mockFileExists).toHaveBeenCalled();
      expect(mockFileJson).toHaveBeenCalled();
      expect(result.toString()).toEqual(sampleAnchor.toString());
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    it("should throw error if anchor does not exist", async () => {
      mockFileExists.mockResolvedValue(false);

      await expect(getAnchor("non-existent")).rejects.toThrow(
        "Anchor 'non-existent' not found"
      );
    });

    it("should handle invalid JSON data", async () => {
      mockFileExists.mockResolvedValue(true);
      mockFileJson.mockResolvedValue({ invalid: "data" });

      await expect(
        getAnchor("invalid-anchor").then((anchor) => anchor.config)
      ).resolves.toEqual({
        id: expect.any(String),
        // Name is auto-generated from timestamp + monitorsHash when empty
        name: expect.stringMatching(/^\d{8}_/),
        timestamp: expect.any(Date),
        monitors: [],
        windows: [],
      });
    });
  });

  describe("list", () => {
    it("should list all anchors without filter", async () => {
      const layout1JSON = {
        ...sampleAnchor.config,
        name: "layout1",
        timestamp: "2024-01-01T12:00:00.000Z",
      };
      const layout2JSON = {
        ...sampleAnchor.config,
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
        monitorHash: "xyz789",
      };

      mockMkdir.mockResolvedValue(undefined);

      mockBunGlobScan.mockReturnValue(
        createAsyncIterable(["layout1.json", "layout2.json"])
      );
      mockFileJson
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await getAnchors();

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors`,
        { recursive: true }
      );
      expect(mockBunGlobScan).toHaveBeenCalledWith({
        cwd: `${mockHomeDirPath}/.anchor/anchors`,
        absolute: true,
      });
      expect(result).toHaveLength(2);
      expect(result[0]?.name).toBe("layout2"); // Newer first
      expect(result[1]?.name).toBe("layout1");
    });

    it("should list anchors filtered by monitor hash", async () => {
      const layout1JSON = {
        ...sampleAnchor.config,
        name: "layout1",
        timestamp: "2024-01-01T12:00:00.000Z",
      };
      const layout2JSON = {
        ...sampleAnchor.config,
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunGlobScan.mockReturnValue(
        createAsyncIterable(["layout1.json", "layout2.json"])
      );
      mockFileJson
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await getAnchors({ monitors: [sampleMonitor] });

      expect(result).toHaveLength(2);
      expect(result[0]?.name).toBe("layout2");
    });

    it("should skip invalid files and log warnings", async () => {
      const validLayout = {
        ...sampleAnchor.config,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunGlobScan.mockReturnValue(
        createAsyncIterable(["valid.json", "invalid.json"])
      );
      mockFileJson
        .mockResolvedValueOnce(validLayout)
        .mockRejectedValueOnce(new Error("Invalid JSON"));

      const consoleSpy = spyOn(console, "warn").mockImplementation(() => {});

      const result = await getAnchors();

      expect(result).toHaveLength(1);
      expect(result[0]?.name).toBe("test-anchor");
      expect(consoleSpy).toHaveBeenCalledWith(
        "Skipping invalid anchor file: invalid.json",
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });

    it("should return empty array when no files exist", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunGlobScan.mockReturnValue(createAsyncIterable([]));

      const result = await getAnchors();

      expect(result).toEqual([]);
    });
  });

  describe("remove", () => {
    it("should remove a anchor from disk", async () => {
      mockFileExists.mockResolvedValue(true);
      mockBunDelete.mockResolvedValue(undefined);

      await sampleAnchor.remove();

      expect(mockFileExists).toHaveBeenCalled();
      expect(Bun.file).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
      expect(mockBunDelete).toHaveBeenCalled();
    });

    it("should throw error if anchor does not exist", async () => {
      mockFileExists.mockResolvedValue(false);

      await expect(Anchor.remove("non-existent")).rejects.toThrow(
        "Anchor 'non-existent' not found"
      );

      expect(mockBunDelete).not.toHaveBeenCalled();
    });

    it("should handle file system errors during removal", async () => {
      mockFileExists.mockResolvedValue(true);
      mockBunDelete.mockRejectedValue(new Error("Permission denied"));

      await expect(sampleAnchor.remove()).rejects.toThrow("Permission denied");
    });
  });

  describe("edge cases", () => {
    it("should handle layout with missing timestamp", async () => {
      const layoutWithoutTimestamp = {
        ...sampleAnchor.config,
        timestamp: "invalid-timestamp" as any,
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithoutTimestamp)).toThrow();
    });

    it("should handle layout with invalid monitor data", async () => {
      const layoutWithInvalidMonitor = {
        ...sampleAnchor.config,
        monitors: [{ ...sampleMonitor, width: "invalid" as any }],
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithInvalidMonitor)).toThrow();
    });

    it("should handle layout with invalid window data", async () => {
      const layoutWithInvalidWindow = {
        ...sampleAnchor.config,
        windows: [{ ...sampleWindow, x: "invalid" as any }],
      };

      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithInvalidWindow)).toThrow();
    });
  });
});
