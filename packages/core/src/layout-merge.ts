import { sameDisplay } from "./monitors.ts";
import type { AnchorMonitor } from "./monitors.ts";
import type { AnchorWindow } from "./windows.ts";

interface AnchorLayout {
  monitors: AnchorMonitor[];
  windows: AnchorWindow[];
}

/** Pair each saved display with at most one current display.
 * UUID matches run first so a legacy name/size fallback cannot take a
 * display that a stable UUID identifies. */
function pairSavedMonitors(
  saved: AnchorMonitor[],
  current: AnchorMonitor[]
): Map<string, AnchorMonitor> {
  const remaining = [...current];
  const pairs = new Map<string, AnchorMonitor>();
  const ordered = saved.toSorted((left, right) => {
    if (left.uuid && !right.uuid) {
      return -1;
    }
    if (!left.uuid && right.uuid) {
      return 1;
    }
    return 0;
  });

  for (const monitor of ordered) {
    const index = remaining.findIndex((candidate) =>
      sameDisplay(monitor, candidate)
    );
    const match = remaining[index];
    if (index === -1 || !match) {
      continue;
    }
    remaining.splice(index, 1);
    pairs.set(monitor.id, match);
  }

  return pairs;
}

/** Merge a live capture into a saved layout.
 *
 * Apps that are open take every window from the capture. Apps that are not
 * open keep every saved window. Current displays replace matching saved
 * displays, and a preserved window follows a matched display's current id.
 * A saved display that matches nothing current stays when a preserved window
 * still references it.
 */
export function mergeCapturedLayout(
  saved: AnchorLayout,
  current: AnchorLayout
): AnchorLayout {
  const openApps = new Set(current.windows.map((window) => window.appName));
  const preserved = saved.windows.filter(
    (window) => !openApps.has(window.appName)
  );
  const pairs = pairSavedMonitors(saved.monitors, current.monitors);
  const referenced = new Set(preserved.map((window) => window.monitorId));

  return {
    monitors: [
      ...current.monitors,
      ...saved.monitors.filter(
        (monitor) => !pairs.has(monitor.id) && referenced.has(monitor.id)
      ),
    ],
    windows: [
      ...preserved.map((window) => {
        const monitor = pairs.get(window.monitorId);
        if (!monitor || monitor.id === window.monitorId) {
          return window;
        }
        return { ...window, monitorId: monitor.id };
      }),
      ...current.windows,
    ],
  };
}
