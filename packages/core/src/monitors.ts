import { $ } from "bun";
import { z } from "zod/v4";

export const AnchorMonitorSchema = z.object({
  height: z.number(),
  id: z.string(),
  uuid: z.string().optional(),
  isPrimary: z.boolean(),
  name: z.string(),
  scaleFactor: z.number(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

export type AnchorMonitor = z.infer<typeof AnchorMonitorSchema>;

/** Convert stored AppKit screen bounds to the top-left coordinates used by Accessibility windows. */
export function toWindowCoordinates(
  monitors: AnchorMonitor[]
): AnchorMonitor[] {
  const primary = monitors.find((monitor) => monitor.isPrimary) ?? monitors[0];
  if (!primary) {
    return [];
  }
  const primaryTop = primary.y + primary.height;
  return monitors.map((monitor) => ({
    ...monitor,
    y: primaryTop - monitor.y - monitor.height,
  }));
}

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
ObjC.import("CoreGraphics");
ObjC.import("CoreFoundation");
const screens = $.NSScreen.screens.js;
const result = screens.map((s, i) => {
  const f = s.frame;
  const desc = s.deviceDescription;
  const screenNumber = ObjC.unwrap(desc.objectForKey($("NSScreenNumber")));
  let uuid;
  try {
    const ref = $.CFUUIDCreateString(null, $.CGDisplayCreateUUIDFromDisplayID(screenNumber));
    uuid = ObjC.unwrap(ObjC.castRefToObject(ref));
  } catch {}
  return {
    id: String(screenNumber),
    uuid,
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
  uuid?: string;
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
 * Bounds stay in AppKit coordinates for compatibility with saved anchors and
 * monitor hashes. Convert with toWindowCoordinates before comparing AX positions.
 */
export async function getMonitors(): Promise<AnchorMonitor[]> {
  try {
    const result =
      await $`osascript -l JavaScript -e ${GET_SCREENS_JXA}`.quiet();
    const stdout = result.text().trim();

    const rawScreens = JSON.parse(stdout) as RawScreenData[];

    if (!Array.isArray(rawScreens) || rawScreens.length === 0) {
      throw new Error("No monitors detected");
    }

    const monitors: AnchorMonitor[] = rawScreens.map((screen) =>
      AnchorMonitorSchema.parse({
        height: screen.height,
        id: screen.id,
        uuid: screen.uuid,
        isPrimary: screen.isPrimary,
        name: screen.name,
        scaleFactor: screen.scaleFactor,
        width: screen.width,
        x: screen.x,
        y: screen.y,
      })
    );

    return monitors;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : JSON.stringify(error);
    throw new Error(`Failed to get monitor information: ${message}`, {
      cause: error,
    });
  }
}

/**
 * Find which monitor contains the given coordinates.
 *
 * First checks for exact containment. If no monitor strictly contains the
 * coordinates (e.g., window is slightly off-screen), finds the closest
 * monitor by calculating the minimum distance to each monitor's bounds.
 */
export function getMonitorByCoordinates(
  x: number,
  y: number,
  monitors: AnchorMonitor[]
): AnchorMonitor | null {
  if (monitors.length === 0) {
    return null;
  }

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
  let closestMonitor: AnchorMonitor | null = null;
  let minDistance = Number.POSITIVE_INFINITY;

  for (const monitor of monitors) {
    // Calculate distance to monitor bounds (0 if inside)
    const dx = Math.max(monitor.x - x, 0, x - (monitor.x + monitor.width - 1));
    const dy = Math.max(monitor.y - y, 0, y - (monitor.y + monitor.height - 1));
    const distance = Math.hypot(dx, dy);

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
export function hashAnchorMonitors(monitors: AnchorMonitor[]): string {
  if (!monitors.length) {
    return "";
  }

  // Create a string representation of the monitor setup
  const monitorSignature = monitors
    .map(
      (monitor) =>
        `${monitor.id}:${monitor.width}x${monitor.height}@${monitor.x},${monitor.y}`
    )
    .sort()
    .join("|");

  return Bun.hash.xxHash32(monitorSignature).toString(16);
}

/** Match physical displays independently of transient display IDs or arrangement. */
export function sameDisplay(
  first: AnchorMonitor,
  second: AnchorMonitor
): boolean {
  if (first.uuid && second.uuid) {
    return first.uuid === second.uuid;
  }
  // Legacy anchors have no UUID. Distinguish models using their saved display traits.
  return (
    first.name === second.name &&
    first.width === second.width &&
    first.height === second.height &&
    first.scaleFactor === second.scaleFactor
  );
}

export function matchMonitors(
  saved: AnchorMonitor[],
  current: AnchorMonitor[]
): boolean {
  if (saved.length !== current.length) {
    return false;
  }
  const remaining = [...current];
  // Resolve UUID matches first so legacy fallback cannot consume another display's match.
  for (const monitor of [...saved].sort(
    (a, b) => Number(Boolean(b.uuid)) - Number(Boolean(a.uuid))
  )) {
    const index = remaining.findIndex((candidate) =>
      sameDisplay(monitor, candidate)
    );
    if (index === -1) {
      return false;
    }
    remaining.splice(index, 1);
  }
  return true;
}

/** Prefer the display containing most of a window, including windows straddling an edge. */
export function getMonitorForBounds(
  bounds: Pick<AnchorMonitor, "x" | "y" | "width" | "height">,
  monitors: AnchorMonitor[]
): AnchorMonitor | null {
  let best: AnchorMonitor | null = null;
  let largestArea = 0;
  for (const monitor of monitors) {
    const width = Math.max(
      0,
      Math.min(bounds.x + bounds.width, monitor.x + monitor.width) -
        Math.max(bounds.x, monitor.x)
    );
    const height = Math.max(
      0,
      Math.min(bounds.y + bounds.height, monitor.y + monitor.height) -
        Math.max(bounds.y, monitor.y)
    );
    if (width * height > largestArea) {
      best = monitor;
      largestArea = width * height;
    }
  }
  return best ?? getMonitorByCoordinates(bounds.x, bounds.y, monitors);
}
