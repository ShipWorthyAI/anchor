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
 * JXA script to get monitor information from NSScreen.
 *
 * This uses JavaScript for Automation (JXA) to access the AppKit framework
 * directly, which provides accurate screen positions unlike system_profiler.
 *
 * Returns JSON array with screen info including proper x,y coordinates.
 */
const GET_SCREENS_JXA = `
ObjC.import("AppKit");
const screens = $.NSScreen.screens.js;
const result = screens.map((s, i) => {
  const f = s.frame;
  const desc = s.deviceDescription;
  const screenNumber = ObjC.unwrap(desc.objectForKey($("NSScreenNumber")));
  return {
    id: String(screenNumber),
    name: ObjC.unwrap(s.localizedName),
    x: f.origin.x,
    y: f.origin.y,
    width: f.size.width,
    height: f.size.height,
    isPrimary: i === 0,
    scaleFactor: s.backingScaleFactor
  };
});
JSON.stringify(result);
`.trim();

/**
 * Raw screen data returned from the JXA script
 */
interface RawScreenData {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isPrimary: boolean;
  scaleFactor: number;
}

/**
 * Get information about currently connected monitors on macOS.
 *
 * This implementation uses JavaScript for Automation (JXA) to access
 * NSScreen from the AppKit framework, which provides accurate screen
 * positions and dimensions.
 *
 * The first screen in NSScreen.screens is always the primary display
 * (the one with the menu bar).
 */
export async function getMonitorAnchors(): Promise<MonitorAnchor[]> {
  try {
    const { stdout } = await execa("osascript", [
      "-l",
      "JavaScript",
      "-e",
      GET_SCREENS_JXA,
    ]);

    const rawScreens = JSON.parse(stdout) as RawScreenData[];

    if (!Array.isArray(rawScreens) || rawScreens.length === 0) {
      throw new Error("No monitors detected");
    }

    const monitors: MonitorAnchor[] = rawScreens.map((screen) =>
      MonitorAnchorSchema.parse({
        id: screen.id,
        name: screen.name,
        width: screen.width,
        height: screen.height,
        x: screen.x,
        y: screen.y,
        isPrimary: screen.isPrimary,
        scaleFactor: screen.scaleFactor,
      })
    );

    return monitors;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    throw new Error(`Failed to get monitor information: ${message}`);
  }
}

/**
 * Find which monitor contains the given coordinates.
 *
 * First checks for exact containment. If no monitor strictly contains the
 * coordinates (e.g., window is slightly off-screen), finds the closest
 * monitor by calculating the minimum distance to each monitor's bounds.
 */
export function getMonitorAnchorByCoordinates(
  x: number,
  y: number,
  monitors: MonitorAnchor[]
): MonitorAnchor | null {
  if (monitors.length === 0) return null;

  // First, check for exact containment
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

  // No exact match - find the closest monitor by distance to bounds
  let closestMonitor: MonitorAnchor | null = null;
  let minDistance = Number.POSITIVE_INFINITY;

  for (const monitor of monitors) {
    // Calculate distance to monitor bounds (0 if inside)
    const dx = Math.max(monitor.x - x, 0, x - (monitor.x + monitor.width - 1));
    const dy = Math.max(monitor.y - y, 0, y - (monitor.y + monitor.height - 1));
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < minDistance) {
      minDistance = distance;
      closestMonitor = monitor;
    }
  }

  return closestMonitor;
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
