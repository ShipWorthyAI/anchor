import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";

import { Anchor, getAnchor, getAnchors } from "../anchors.ts";
import * as location from "../location.ts";
import type { AnchorMonitor } from "../monitors.ts";
import { save as saveStorage } from "../storage.ts";
import type { AnchorWindow } from "../windows.ts";

// Mock Bun.file and Bun.write
const mockFileExists = mock<() => Promise<boolean>>(async () => false);
const mockFileJson = mock<() => Promise<unknown>>(async () => ({}));
const mockBunWrite = mock<() => Promise<number>>(async () => 0);
const mockBunDelete = mock<() => Promise<void>>(async () => {});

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
        const value = items[index]!;
        index += 1;
        return { done: false, value };
      }
      return { done: true, value: undefined } as IteratorResult<T>;
    },
  };
}

const mockBunGlobScan = mock<() => AsyncIterableIterator<string>>(() =>
  createAsyncIterable([])
);
const mockBunGlob = mock(() => ({
  scan: mockBunGlobScan,
}));
const mockBunFile = mock((filePath: string) => ({
  delete: mockBunDelete,
  exists: mockFileExists,
  json: mockFileJson,
  path: filePath,
}));
const mockBunWriteImpl = mock(
  async (filePath: string | URL, content: string) => {
    lastWrittenPath = filePath.toString();
    lastWrittenContent = content;
    return mockBunWrite();
  }
);

const originalBunGlob = Bun.Glob;
const originalBunFile = Bun.file;
const originalBunWrite = Bun.write;

// Sample test data
const sampleMonitor: AnchorMonitor = {
  height: 1080,
  id: "monitor1",
  isPrimary: true,
  name: "Main Display",
  scaleFactor: 1,
  width: 1920,
  x: 0,
  y: 0,
};

const sampleWindow: AnchorWindow = {
  appName: "TestApp",
  height: 600,
  id: "window1",
  isMaximized: false,
  isMinimized: false,
  isVisible: true,
  monitorId: "monitor1",
  title: "Test Window",
  width: 800,
  x: 100,
  y: 100,
};

const sampleAnchor = new Anchor({
  monitors: [sampleMonitor],
  name: "test-anchor",
  timestamp: new Date("2024-01-01T12:00:00Z"),
  windows: [sampleWindow],
});

const mockHomeDirPath = "/mock/home";

describe("anchors", () => {
  let getCurrentLocation: ReturnType<typeof spyOn>;
  let mockMkdir: ReturnType<typeof spyOn>;
  let mockChmod: ReturnType<typeof spyOn>;
  let mockHomedir: ReturnType<typeof spyOn>;

  beforeEach(() => {
    Bun.Glob = mockBunGlob as unknown as typeof Bun.Glob;
    Bun.file = mockBunFile as unknown as typeof Bun.file;
    Bun.write = mockBunWriteImpl as unknown as typeof Bun.write;
    getCurrentLocation = spyOn(
      location,
      "getCurrentLocation"
    ).mockImplementation(async () => {});
    mockMkdir = spyOn(fs, "mkdir").mockResolvedValue(undefined);
    mockChmod = spyOn(fs, "chmod").mockResolvedValue(undefined);
    mockHomedir = spyOn(os, "homedir").mockReturnValue(mockHomeDirPath);
    mockBunGlob.mockClear();
    mockBunGlobScan.mockClear();
    mockBunFile.mockClear();
    mockBunWriteImpl.mockClear();
    mockFileExists.mockClear();
    mockFileJson.mockClear();
    mockBunWrite.mockClear();
    mockBunDelete.mockClear();
    lastWrittenPath = "";
    lastWrittenContent = "";
  });

  afterEach(() => {
    Bun.Glob = originalBunGlob;
    Bun.file = originalBunFile;
    Bun.write = originalBunWrite;
    getCurrentLocation.mockRestore();
    mockMkdir.mockRestore();
    mockChmod.mockRestore();
    mockHomedir.mockRestore();
    mockBunGlobScan.mockReset();
    mockFileExists.mockReset();
    mockFileJson.mockReset();
    mockBunWrite.mockReset();
    mockBunDelete.mockReset();
  });

  describe("getFilePath", () => {
    it("prefers the normalized filename when both formats exist", async () => {
      mockFileExists.mockResolvedValue(true);
      expect(await Anchor.getFilePath("Home Office")).toBe(
        "/mock/home/.anchor/anchors/home-office.json"
      );
      expect(mockFileJson).not.toHaveBeenCalled();
    });

    it("finds a legacy filename when the normalized file is absent", async () => {
      mockFileExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      expect(await Anchor.getFilePath("Home Office")).toBe(
        "/mock/home/.anchor/anchors/Home Office.json"
      );
    });

    it("rejects a missing anchor", async () => {
      mockFileExists.mockResolvedValue(false);
      await Promise.resolve(
        expect(Anchor.getFilePath("Missing")).rejects.toThrow(
          "Anchor 'Missing' not found"
        )
      );
    });

    it.each([
      "../../etc/passwd",
      "../foo",
      "a/b",
      "a\\b",
      "..",
      ".",
      "foo\0bar",
    ])("rejects path traversal id %j without accessing disk", async (badId) => {
      mockFileExists.mockResolvedValue(true);

      await Promise.resolve(
        expect(Anchor.getFilePath(badId)).rejects.toThrow(/Invalid anchor id/i)
      );
      await Promise.resolve(
        expect(Anchor.load(badId)).rejects.toThrow(/Invalid anchor id/i)
      );
      await Promise.resolve(
        expect(Anchor.remove(badId)).rejects.toThrow(/Invalid anchor id/i)
      );
      expect(mockBunFile).not.toHaveBeenCalled();
      expect(mockBunDelete).not.toHaveBeenCalled();
      expect(mockFileJson).not.toHaveBeenCalled();
    });
  });

  describe("saveWindow", () => {
    it("updates only the selected window and monitor while preserving location", async () => {
      const originalLocation = {
        latitude: 30.2,
        longitude: -97.7,
        accuracy: 10,
        timestamp: new Date("2026-09-28T12:00:00Z"),
      };
      const other = { ...sampleWindow, id: "other", title: "Other", x: 500 };
      const otherMonitor = {
        ...sampleMonitor,
        id: "other-display",
        name: "Other display",
      };
      const anchor = new Anchor({
        name: "Selected update",
        monitors: [sampleMonitor, otherMonitor],
        windows: [sampleWindow, other],
        location: originalLocation,
        timestamp: new Date("2024-01-01T12:00:00Z"),
      });
      const updated = {
        ...sampleWindow,
        id: "new-process-window",
        x: 250,
        width: 900,
      };
      const monitor = { ...sampleMonitor, name: "Current display" };
      await anchor.saveWindow(updated, monitor, sampleWindow);
      const saved = new Anchor(lastWrittenContent);
      expect(saved.windows).toEqual([updated, other]);
      expect(saved.monitors).toEqual([monitor, otherMonitor]);
      expect(saved.location).toEqual(originalLocation);
      expect(saved.name).toBe("Selected update");
      expect(saved.timestamp.getTime()).toBeGreaterThan(
        new Date("2024-01-01T12:00:00Z").getTime()
      );
      expect(getCurrentLocation).not.toHaveBeenCalled();
    });

    it("adds an unlisted window and its monitor without replacing saved windows", async () => {
      const monitor = {
        ...sampleMonitor,
        id: "new-display",
        name: "New display",
      };
      const added = {
        ...sampleWindow,
        id: "new-window",
        title: "New window",
        monitorId: monitor.id,
      };
      const anchor = new Anchor({
        name: "Add window",
        monitors: [sampleMonitor],
        windows: [sampleWindow],
      });
      await anchor.saveWindow(added, monitor);
      const saved = new Anchor(lastWrittenContent);
      expect(saved.windows).toEqual([sampleWindow, added]);
      expect(saved.monitors).toEqual([sampleMonitor, monitor]);
      expect(getCurrentLocation).not.toHaveBeenCalled();
    });

    it("rejects a stale saved-window selection before writing", async () => {
      const anchor = new Anchor({
        name: "Stale",
        monitors: [sampleMonitor],
        windows: [{ ...sampleWindow, x: 999 }],
      });
      let caught: unknown;
      try {
        await anchor.saveWindow(
          { ...sampleWindow, x: 250 },
          sampleMonitor,
          sampleWindow
        );
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(mockBunWrite).not.toHaveBeenCalled();
      expect(anchor.windows[0]?.x).toBe(999);
    });

    it("rejects an unrelated monitor before writing", async () => {
      const anchor = new Anchor({
        name: "Wrong monitor",
        monitors: [sampleMonitor],
        windows: [sampleWindow],
      });
      let caught: unknown;
      try {
        await anchor.saveWindow(
          sampleWindow,
          { ...sampleMonitor, id: "wrong" },
          sampleWindow
        );
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(mockBunWrite).not.toHaveBeenCalled();
    });
  });

  it("removes only the selected snapshot from an existing legacy anchor file", async () => {
    const otherWindow = { ...sampleWindow, x: 900 };
    const anchor = new Anchor({
      ...sampleAnchor.config,
      name: "Home Office",
      windows: [sampleWindow, otherWindow],
    });
    mockFileExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await anchor.removeWindow(sampleWindow);

    const saved = new Anchor(lastWrittenContent);
    expect(lastWrittenPath).toBe("/mock/home/.anchor/anchors/Home Office.json");
    expect(saved.windows).toEqual([otherWindow]);
    expect(saved.monitors).toEqual([sampleMonitor]);
    expect(getCurrentLocation).not.toHaveBeenCalled();
    expect(anchor.windows).toEqual(saved.windows);
    await Promise.resolve(
      expect(anchor.removeWindow(sampleWindow)).rejects.toThrow(
        "The saved window changed"
      )
    );
    expect(mockBunWrite).toHaveBeenCalledTimes(1);
  });

  describe("save", () => {
    const home = {
      latitude: 30.2672,
      longitude: -97.7431,
      accuracy: 25,
      timestamp: new Date("2026-09-28T12:00:00Z"),
    };

    it("persists the location and measurement time and restores them on load", async () => {
      getCurrentLocation.mockResolvedValue(home);
      const anchor = new Anchor({ name: "home" });
      await anchor.save();
      const restored = new Anchor(lastWrittenContent);
      expect(restored.location).toEqual(home);
      expect(restored.config.location).toEqual(home);
      expect(restored.validate().location).toEqual(home);
    });

    it("refreshes the location for each save", async () => {
      const office = { ...home, latitude: 30.3 };
      getCurrentLocation
        .mockResolvedValueOnce(home)
        .mockResolvedValueOnce(office);
      const anchor = new Anchor({ name: "desk" });
      await anchor.save();
      await anchor.save();
      expect(new Anchor(lastWrittenContent).location).toEqual(office);
      expect(getCurrentLocation).toHaveBeenCalledTimes(2);
    });

    it("clears a previous location when the next save cannot locate the user", async () => {
      const anchor = new Anchor({ name: "desk", location: home });
      await anchor.save();
      expect(new Anchor(lastWrittenContent).location).toBeUndefined();
      expect(JSON.parse(lastWrittenContent)).not.toHaveProperty("location");
    });

    it("preserves the saved location when renaming at another desk", async () => {
      mockFileExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      const anchor = new Anchor({ name: "desk", location: home });
      await anchor.rename("Home");
      expect(new Anchor(lastWrittenContent).location).toEqual(home);
      expect(getCurrentLocation).not.toHaveBeenCalled();
    });

    it("loads legacy anchors without location", () => {
      const anchor = new Anchor(
        JSON.stringify({
          name: "old desk",
          monitors: [],
          windows: [],
          timestamp: "2024-01-01T12:00:00Z",
        })
      );
      expect(anchor.location).toBeUndefined();
    });

    it("keeps unnamed home and office saves distinct with the same monitors", () => {
      const homeAnchor = new Anchor({
        monitors: [sampleMonitor],
        timestamp: new Date("2026-09-28T08:00:00Z"),
      });
      const officeAnchor = new Anchor({
        monitors: [sampleMonitor],
        timestamp: new Date("2026-09-28T09:00:00Z"),
      });
      expect(homeAnchor.id).not.toBe(officeAnchor.id);
    });

    it("should save a anchor to disk", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);

      await sampleAnchor.save();

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors`,
        { mode: 0o700, recursive: true }
      );
      expect(mockChmod).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`,
        0o600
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

    it("still succeeds when chmod fails after writing", async () => {
      mockMkdir.mockResolvedValue(undefined);
      mockBunWrite.mockResolvedValue(0);
      mockChmod.mockRejectedValue(new Error("EPERM"));

      await sampleAnchor.save();

      expect(lastWrittenPath).toBe(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
    });

    it("rejects saving an anchor whose id slugifies to empty", async () => {
      const invalidAnchor = new Anchor({
        ...sampleAnchor.config,
        name: "!!!",
      });

      await Promise.resolve(
        expect(invalidAnchor.save()).rejects.toThrow(/Invalid anchor id/i)
      );
      await Promise.resolve(
        expect(saveStorage("!!!", "{}")).rejects.toThrow(/Invalid anchor id/i)
      );
      await Promise.resolve(
        expect(saveStorage("../escape", "{}")).rejects.toThrow(
          /Invalid anchor id/i
        )
      );
      expect(mockMkdir).not.toHaveBeenCalled();
      expect(mockBunWrite).not.toHaveBeenCalled();
    });

    it("should generate auto name if layout name is empty", async () => {
      mockMkdir.mockResolvedValue();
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
      expect(writtenData.name).toMatch(/^\d{8}T\d{9}Z_f8dedd8$/);
    });

    it("should handle file system errors", async () => {
      mockMkdir.mockRejectedValue(new Error("Permission denied"));

      await Promise.resolve(
        expect(sampleAnchor.save()).rejects.toThrow("Permission denied")
      );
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

      await Promise.resolve(
        expect(getAnchor("non-existent")).rejects.toThrow(
          "Anchor 'non-existent' not found"
        )
      );
    });

    it("should handle invalid JSON data", async () => {
      mockFileExists.mockResolvedValue(true);
      mockFileJson.mockResolvedValue({ invalid: "data" });

      await Promise.resolve(
        expect(
          getAnchor("invalid-anchor").then((anchor) => anchor.config)
        ).resolves.toEqual({
          id: expect.any(String),
          // Name is auto-generated from timestamp + monitorsHash when empty
          name: expect.stringMatching(/^\d{8}T/),
          location: undefined,
          timestamp: expect.any(Date),
          monitors: [],
          windows: [],
        })
      );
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
        monitorHash: "xyz789",
        name: "layout2",
        timestamp: "2024-01-02T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue();

      mockBunGlobScan.mockReturnValue(
        createAsyncIterable(["layout1.json", "layout2.json"])
      );
      mockFileJson
        .mockResolvedValueOnce(layout1JSON)
        .mockResolvedValueOnce(layout2JSON);

      const result = await getAnchors();

      expect(mockMkdir).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors`,
        { mode: 0o700, recursive: true }
      );
      expect(mockBunGlobScan).toHaveBeenCalledWith({
        absolute: true,
        cwd: `${mockHomeDirPath}/.anchor/anchors`,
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

      mockMkdir.mockResolvedValue();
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

    it("should exclude anchors saved for a different monitor configuration", async () => {
      const deskJSON = {
        ...sampleAnchor.config,
        name: "desk",
        timestamp: "2024-01-02T12:00:00.000Z",
      };
      const laptopJSON = {
        ...sampleAnchor.config,
        monitors: [
          {
            ...sampleMonitor,
            height: 1440,
            id: "monitor2",
            width: 2560,
          },
        ],
        name: "laptop",
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue();
      mockBunGlobScan.mockReturnValue(
        createAsyncIterable(["desk.json", "laptop.json"])
      );
      mockFileJson
        .mockResolvedValueOnce(deskJSON)
        .mockResolvedValueOnce(laptopJSON);

      const result = await getAnchors({ monitors: [sampleMonitor] });

      expect(result).toHaveLength(1);
      expect(result[0]?.name).toBe("desk");
    });

    it("should skip invalid files and log warnings", async () => {
      const validLayout = {
        ...sampleAnchor.config,
        timestamp: "2024-01-01T12:00:00.000Z",
      };

      mockMkdir.mockResolvedValue();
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
      mockMkdir.mockResolvedValue();
      mockBunGlobScan.mockReturnValue(createAsyncIterable([]));

      const result = await getAnchors();

      expect(result).toEqual([]);
    });
  });

  describe("rename", () => {
    it("should save under the new slug and remove the old file", async () => {
      mockMkdir.mockResolvedValue();
      mockBunWrite.mockResolvedValue(0);
      mockFileExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      mockBunDelete.mockResolvedValue();

      const anchor = new Anchor({
        monitors: [sampleMonitor],
        name: "test-anchor",
        timestamp: new Date("2024-01-01T12:00:00Z"),
        windows: [sampleWindow],
      });

      await anchor.rename("Desk Setup");

      expect(anchor.name).toBe("Desk Setup");
      expect(lastWrittenPath).toBe(
        `${mockHomeDirPath}/.anchor/anchors/desk-setup.json`
      );
      expect(JSON.parse(lastWrittenContent).name).toBe("Desk Setup");
      expect(Bun.file).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
      expect(mockBunDelete).toHaveBeenCalled();
    });

    it("should keep the same file when the slug does not change", async () => {
      mockMkdir.mockResolvedValue();
      mockBunWrite.mockResolvedValue(0);

      const anchor = new Anchor({
        monitors: [sampleMonitor],
        name: "test-anchor",
        timestamp: new Date("2024-01-01T12:00:00Z"),
        windows: [sampleWindow],
      });

      await anchor.rename("Test Anchor");

      expect(anchor.name).toBe("Test Anchor");
      expect(lastWrittenPath).toBe(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
      expect(mockBunDelete).not.toHaveBeenCalled();
    });

    it("should reject an empty name", async () => {
      const anchor = new Anchor({
        monitors: [sampleMonitor],
        name: "test-anchor",
        timestamp: new Date("2024-01-01T12:00:00Z"),
        windows: [sampleWindow],
      });

      await Promise.resolve(
        expect(anchor.rename("   ")).rejects.toThrow(
          "Anchor name cannot be empty"
        )
      );
      expect(mockBunWrite).not.toHaveBeenCalled();
    });

    it("should reject a name that cannot be used as a file id", async () => {
      const anchor = new Anchor({
        monitors: [sampleMonitor],
        name: "test-anchor",
        timestamp: new Date("2024-01-01T12:00:00Z"),
        windows: [sampleWindow],
      });

      await Promise.resolve(
        expect(anchor.rename("!!!")).rejects.toThrow(
          "Anchor name must contain letters or numbers"
        )
      );
      expect(mockBunWrite).not.toHaveBeenCalled();
    });

    it("should reject a name that collides with another anchor", async () => {
      mockFileExists.mockResolvedValue(true);

      const anchor = new Anchor({
        monitors: [sampleMonitor],
        name: "test-anchor",
        timestamp: new Date("2024-01-01T12:00:00Z"),
        windows: [sampleWindow],
      });

      await Promise.resolve(
        expect(anchor.rename("Desk Setup")).rejects.toThrow(
          "An anchor named 'Desk Setup' already exists"
        )
      );
      expect(mockBunWrite).not.toHaveBeenCalled();
    });
  });

  describe("remove", () => {
    it("should remove a anchor from disk", async () => {
      mockFileExists.mockResolvedValue(true);
      mockBunDelete.mockResolvedValue();

      await sampleAnchor.remove();

      expect(mockFileExists).toHaveBeenCalled();
      expect(Bun.file).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors/test-anchor.json`
      );
      expect(mockBunDelete).toHaveBeenCalled();
    });

    it("should throw error if anchor does not exist", async () => {
      mockFileExists.mockResolvedValue(false);

      await Promise.resolve(
        expect(Anchor.remove("non-existent")).rejects.toThrow(
          "Anchor 'non-existent' not found"
        )
      );

      expect(mockBunDelete).not.toHaveBeenCalled();
    });

    it("should remove anchors saved with underscores still in the filename", async () => {
      mockFileExists.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      mockBunDelete.mockResolvedValue();

      await Anchor.remove("20260202_35199559");

      expect(Bun.file).toHaveBeenCalledWith(
        `${mockHomeDirPath}/.anchor/anchors/20260202_35199559.json`
      );
      expect(mockBunDelete).toHaveBeenCalled();
    });

    it("should handle file system errors during removal", async () => {
      mockFileExists.mockResolvedValue(true);
      mockBunDelete.mockRejectedValue(new Error("Permission denied"));

      await Promise.resolve(
        expect(sampleAnchor.remove()).rejects.toThrow("Permission denied")
      );
    });
  });

  describe("edge cases", () => {
    it("should handle layout with missing timestamp", async () => {
      const layoutWithoutTimestamp = {
        ...sampleAnchor.config,
        timestamp: "invalid-timestamp" as unknown as Date,
      };

      mockMkdir.mockResolvedValue();
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithoutTimestamp)).toThrow();
    });

    it("should handle layout with invalid monitor data", async () => {
      const layoutWithInvalidMonitor = {
        ...sampleAnchor.config,
        monitors: [{ ...sampleMonitor, width: "invalid" as unknown as number }],
      };

      mockMkdir.mockResolvedValue();
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithInvalidMonitor)).toThrow();
    });

    it("should handle layout with invalid window data", async () => {
      const layoutWithInvalidWindow = {
        ...sampleAnchor.config,
        windows: [{ ...sampleWindow, x: "invalid" as unknown as number }],
      };

      mockMkdir.mockResolvedValue();
      mockBunWrite.mockResolvedValue(0);

      expect(() => new Anchor(layoutWithInvalidWindow)).toThrow();
    });
  });
});
