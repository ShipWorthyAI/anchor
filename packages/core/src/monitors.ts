import { execa } from "execa";
import { z } from "zod/v4";
import type { MonitorAnchor } from "./types.ts";

export const MonitorAnchorSchema = z.object({
  id: z.string(),
  name: z.string(),
  width: z.number(),
  height: z.number(),
  x: z.number(),
  y: z.number(),
  isPrimary: z.boolean(),
  scaleFactor: z.number(),
});

/**
 * Get information about currently connected monitors on macOS.
 *
 * This implementation shells out to:
 *   system_profiler SPDisplaysDataType -json
 * and then massages the resulting JSON into the canonical `MonitorAnchor` shape
 * used throughout the SDK.
 *
 * NOTE: `system_profiler` output differs slightly between macOS versions. For
 * that reason the parsing logic is intentionally defensive – it relies only on
 * the handful of properties that have been stable for years and falls back to
 * sensible defaults whenever a datum cannot be found.
 */
export async function getMonitorAnchors(): Promise<MonitorAnchor[]> {
  try {
    const { stdout } = await execa("system_profiler", [
      "SPDisplaysDataType",
      "-json",
    ]);

    const profilerJson = JSON.parse(stdout) as Record<string, unknown>;

    const gpuBlocks: unknown[] = Array.isArray(
      (profilerJson as { SPDisplaysDataType?: unknown }).SPDisplaysDataType
    )
      ? ((profilerJson as { SPDisplaysDataType?: unknown })
          .SPDisplaysDataType as unknown[])
      : [];

    const monitors: MonitorAnchor[] = [];

    for (const gpu of gpuBlocks) {
      if (!gpu || typeof gpu !== "object") continue;
      // Each GPU block may expose one or more attached displays under
      // `spdisplays_ndrvs` (the naming is… historical).
      const ndrvsRaw = (gpu as { spdisplays_ndrvs?: unknown }).spdisplays_ndrvs;
      const ndrvs: unknown[] | undefined = Array.isArray(ndrvsRaw)
        ? ndrvsRaw
        : undefined;
      if (!Array.isArray(ndrvs)) continue;

      for (const display of ndrvs) {
        if (!display || typeof display !== "object") continue;
        const d = display as {
          spdisplays_display_id?: unknown;
          spdisplays_alias_id?: unknown;
          _name?: unknown;
          spdisplays_resolution?: unknown;
          spdisplays_origin?: unknown;
          spdisplays_ui_bounds?: unknown;
          spdisplays_main?: unknown;
          spdisplays_pixels?: unknown;
        };

        // 1. Identifier – use the numeric `spdisplays_display_id` when
        // available.  Fallback to `spdisplays_alias_id` or, ultimately, the
        // current monitors.length index to guarantee uniqueness.
        const rawId =
          d.spdisplays_display_id ?? d.spdisplays_alias_id ?? undefined;
        const id = rawId ? String(rawId) : `display-${monitors.length + 1}`;

        // 2. Name – taken directly from the internal `_name` field.
        const name: string = d._name ? String(d._name) : id;

        // 3. Resolution – reported as a string, e.g. "2560 x 1440",
        // "3024 x 1964 Retina" … we only care about the two integers.
        let width = 0;
        let height = 0;
        const resolutionString = d.spdisplays_resolution;
        if (typeof resolutionString === "string") {
          const resMatch = resolutionString.match(/(\d+)\s*x\s*(\d+)/);
          if (resMatch) {
            width = Number.parseInt(resMatch[1], 10);
            height = Number.parseInt(resMatch[2], 10);
          }
        }

        // 4. Origin – modern macOS versions expose `spdisplays_origin` in the
        // form "(x,y)"; older versions expose `spdisplays_ui_bounds` e.g.
        // "{{x, y}, {w, h}}".  We try to pull the numbers out in the simplest
        // possible way: grab the first two integers we see.
        let x = 0;
        let y = 0;
        const originCandidate1 = d.spdisplays_origin;
        const originCandidate2 = d.spdisplays_ui_bounds;
        const originString: string | undefined =
          typeof originCandidate1 === "string"
            ? originCandidate1
            : typeof originCandidate2 === "string"
              ? originCandidate2
              : undefined;
        if (originString) {
          const nums = originString.match(/-?\d+/g);
          if (nums && nums.length >= 2) {
            x = Number.parseInt(nums[0], 10);
            y = Number.parseInt(nums[1], 10);
          }
        }

        // 5. Primary flag – presence of `spdisplays_main` with value
        // "spdisplays_yes" seems to be consistent.
        const isPrimary = d.spdisplays_main === "spdisplays_yes";

        // 6. Scale factor – Retina displays usually expose
        // `spdisplays_pixels` containing the word "Retina".  We treat those as
        // 2×, everything else as 1×.
        const pixelsString = d.spdisplays_pixels;
        const scaleFactor: number =
          typeof pixelsString === "string" &&
          pixelsString.toLowerCase().includes("retina")
            ? 2
            : 1;

        const monitorAnchor = MonitorAnchorSchema.parse({
          id,
          name,
          width,
          height,
          x,
          y,
          isPrimary,
          scaleFactor,
        });

        monitors.push(monitorAnchor);
      }
    }

    if (monitors.length === 0) {
      throw new Error("No monitors detected");
    }

    return monitors;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    throw new Error(`Failed to get monitor information: ${message}`);
  }
}

/**
 * Find which monitor contains the given coordinates
 */
export function getMonitorAnchorByCoordinates(
  x: number,
  y: number,
  monitors: MonitorAnchor[]
): MonitorAnchor | null {
  for (const monitor of monitors) {
    if (
      x >= monitor.x &&
      x < monitor.x + monitor.width &&
      y >= monitor.y &&
      y < monitor.y + monitor.height
    ) {
      return monitor;
    }
  }
  return null;
}

/**
 * Creates a deterministic hash from monitor setup (IDs and resolutions).
 * This is used to quickly identify if the monitor configuration has changed.
 */
export function hashMonitorAnchors(monitors: MonitorAnchor[]): string {
  if (!monitors.length) return "";

  // Sort monitors by ID for consistent hashing
  const sortedMonitors = [...monitors].sort((a, b) => a.id.localeCompare(b.id));

  // Create a string representation of the monitor setup
  const monitorSignature = sortedMonitors
    .map(
      (monitor) =>
        `${monitor.id}:${monitor.width}x${monitor.height}@${monitor.x},${monitor.y}`
    )
    .join("|");

  // Simple hash function (djb2 algorithm)
  let hash = 5381;
  for (let i = 0; i < monitorSignature.length; i++) {
    hash = (hash << 5) + hash + monitorSignature.charCodeAt(i);
  }

  // Convert to positive hex string
  return Math.abs(hash).toString(16);
}
