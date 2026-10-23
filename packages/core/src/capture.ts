import type { AnchorMonitor } from "./monitors.ts";
import { getMonitors } from "./monitors.ts";
import {
  checkPermission,
  openAccessibilityPreferences,
} from "./permissions.ts";
import type { AnchorWindow } from "./windows.ts";
import { getWindows } from "./windows.ts";

export interface CurrentLayout {
  monitors: AnchorMonitor[];
  windows: AnchorWindow[];
}

/**
 * Capture the current monitors and windows.
 *
 * Refuses an empty window list: that is a failed Accessibility capture, not a
 * valid 0-window layout.
 */
export async function captureCurrentLayout(): Promise<CurrentLayout> {
  if (!(await checkPermission())) {
    await openAccessibilityPreferences();
    throw new Error(
      "Accessibility permission is required to save window layouts. Enable Anchor in System Settings > Privacy & Security > Accessibility, then try again."
    );
  }

  const monitorsPromise = getMonitors();
  const windows = await getWindows(monitorsPromise);
  const monitors = await monitorsPromise;

  if (windows.length === 0) {
    await openAccessibilityPreferences();
    throw new Error(
      "No windows were captured. Enable Anchor in System Settings > Privacy & Security > Accessibility, then quit and reopen Anchor."
    );
  }

  return { monitors, windows };
}
