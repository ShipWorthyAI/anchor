import { afterEach, describe, expect, it, spyOn } from "bun:test";
import type { Mock } from "bun:test";

import * as applescript from "../applescript.ts";
import { AnchorLocationSchema, getCurrentLocation } from "../location.ts";

const fix = {
  latitude: 30.2672,
  longitude: -97.7431,
  accuracy: 25,
  timestamp: "2026-09-28T12:00:00.000Z",
};

describe("location capture", () => {
  let runAppleScript: Mock<typeof applescript.runAppleScript> | undefined;

  afterEach(() => {
    runAppleScript?.mockRestore();
  });

  it("validates coordinates, accuracy, and measurement time", () => {
    expect(AnchorLocationSchema.parse(fix).timestamp).toEqual(
      new Date(fix.timestamp)
    );
    for (const invalid of [
      { latitude: 91 },
      { longitude: -181 },
      { accuracy: -1 },
      { latitude: Number.NaN },
      { timestamp: "invalid" },
    ]) {
      expect(
        AnchorLocationSchema.safeParse({ ...fix, ...invalid }).success
      ).toBe(false);
    }
  });

  it("returns a validated native location with a bounded capture", async () => {
    runAppleScript = spyOn(applescript, "runAppleScript").mockResolvedValue(
      JSON.stringify(fix)
    );
    const location = await getCurrentLocation();
    if (process.platform !== "darwin") {
      expect(location).toBeUndefined();
      expect(runAppleScript).not.toHaveBeenCalled();
      return;
    }
    expect(location).toEqual({ ...fix, timestamp: new Date(fix.timestamp) });
    expect(runAppleScript).toHaveBeenCalledWith(expect.any(String), {
      language: "JavaScript",
      timeoutMs: 12_000,
    });
  });

  it.each(["null", "", "not json", JSON.stringify({ ...fix, accuracy: -1 })])(
    "returns no location for unavailable or malformed output: %s",
    async (output) => {
      runAppleScript = spyOn(applescript, "runAppleScript").mockResolvedValue(
        output
      );
      expect(await getCurrentLocation()).toBeUndefined();
    }
  );

  it("returns no location when the native process fails or times out", async () => {
    runAppleScript = spyOn(applescript, "runAppleScript").mockRejectedValue(
      new Error("Timed out")
    );
    expect(await getCurrentLocation()).toBeUndefined();
  });
});
