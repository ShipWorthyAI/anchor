import z from "zod/v4";
import { escapeAppleScriptString, runAppleScript } from "./applescript.ts";
import {
  getMonitorAnchorByCoordinates,
  getMonitorAnchors,
} from "./monitors.ts";
import type { MonitorAnchor, WindowAnchor } from "./types.ts";
import { clampBounds, parseCSVLine } from "./utils.ts";

export const WindowAnchorSchema = z.object({
  id: z.string(),
  title: z.string(),
  appName: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  isMinimized: z.boolean(),
  isMaximized: z.boolean(),
  isVisible: z.boolean(),
  monitorId: z.string(),
});

const GET_WINDOWS_JXA = `
tell application "System Events"
  set outputLines to {}
  repeat with proc in (every process whose background only is false)
    try
      set procName to name of proc
      set procId to unix id of proc
      repeat with w in windows of proc
        try
          -- Get position and size (these are usually supported)
          set {posX, posY} to position of w
          set {sizeX, sizeY} to size of w
          set winTitle to name of w
          
          -- Try to get minimized and visible properties, use defaults if not supported
          -- Use AXMinimized attribute which is more reliable than the minimized property
          try
            set isMin to value of attribute "AXMinimized" of w
          on error
            set isMin to false
          end try
          
          try
            set isVis to visible of w
          on error
            set isVis to true
          end try
          
          -- Use AXFullScreen attribute to detect maximized/full screen state
          try
            set isMax to value of attribute "AXFullScreen" of w
          on error
            set isMax to false
          end try
          
          -- Format as comma-separated values with quoted strings
          set windowLine to "\\"" & procName & "\\", " & procId & ", \\"" & winTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax
          set end of outputLines to windowLine
        on error errMsg
          -- Skip windows that can't be accessed
        end try
      end repeat
    end try
  end repeat
  
  -- Join lines with newlines
  set AppleScript's text item delimiters to "\\n"
  set output to outputLines as string
  set AppleScript's text item delimiters to ""
  
  return output
end tell
  `;

/**
 * Get the list of currently open windows using AppleScript
 * @returns Promise resolving to array of WindowAnchor objects
 */
export async function getWindowAnchors(
  monitors?: MonitorAnchor[]
): Promise<WindowAnchor[]> {
  const monitorsToUse = monitors ? monitors : await getMonitorAnchors();

  try {
    const result = await runAppleScript(GET_WINDOWS_JXA.trim());
    const windows = parseWindowData(result);

    // Assign proper monitorId based on window coordinates
    for (const window of windows) {
      const monitor = getMonitorAnchorByCoordinates(
        window.x,
        window.y,
        monitorsToUse
      );
      if (monitor) {
        window.monitorId = monitor.id;
      } else if (monitorsToUse.length > 0) {
        // Fallback to primary monitor or first monitor if coordinates don't match
        const primaryMonitor =
          monitorsToUse.find((m) => m.isPrimary) || monitorsToUse[0]!;
        window.monitorId = primaryMonitor.id;
      }
    }

    return windows;
  } catch (error) {
    // Check for permission errors
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.includes("assistive access")) {
      throw new Error(
        "Permission denied: Please grant Terminal/your application permission to control System Events in System Preferences > Privacy & Security > Accessibility"
      );
    }
    throw new Error(`Failed to list open windows: ${errorMessage}`);
  }
}

/**
 * Apply a window layout by moving and resizing windows to their specified positions
 * @param windows Array of WindowAnchor objects with target positions
 */
export async function applyWindowAnchors(
  anchors: WindowAnchor[]
): Promise<void> {
  // Get current monitors to validate bounds
  const monitors = await getMonitorAnchors();

  for (const window of anchors) {
    try {
      // Find the target monitor for this window
      const targetMonitor =
        getMonitorAnchorByCoordinates(window.x, window.y, monitors) ||
        monitors[0]!;

      // Clamp the window bounds to ensure it stays on screen
      const clampedBounds = clampBounds(window, targetMonitor);

      // Escape window title and app name for AppleScript
      const escapedTitle = escapeAppleScriptString(window.title);
      const escapedAppName = escapeAppleScriptString(window.appName);

      // Generate AppleScript to move and resize the window
      // First try to find window by exact title, then fall back to any window of the app
      const script = `
tell application "System Events"
  try
    set targetApp to first process whose name is "${escapedAppName}"
    tell targetApp
      set windowMoved to false

      try
        set targetWindow to first window whose name is "${escapedTitle}"
        set position of targetWindow to {${clampedBounds.x}, ${clampedBounds.y}}
        set size of targetWindow to {${clampedBounds.width}, ${clampedBounds.height}}
        set windowMoved to true
      end try

      if not windowMoved then
        try
          if (count of windows) > 0 then
            set targetWindow to window 1
            set position of targetWindow to {${clampedBounds.x}, ${clampedBounds.y}}
            set size of targetWindow to {${clampedBounds.width}, ${clampedBounds.height}}
          end if
        end try
      end if
    end tell
  end try
end tell
      `.trim();

      await runAppleScript(script);
    } catch (error) {
      console.warn(
        `Failed to move window "${window.title}" for app "${window.appName}": ${error}`
      );
    }
  }
}

/**
 * Parse the AppleScript output into WindowAnchor objects
 */
function parseWindowData(rawData: string): WindowAnchor[] {
  const windows: WindowAnchor[] = [];

  // Split by newlines to get individual window records
  const lines = rawData.split("\n").filter((line) => line.trim());

  for (const line of lines) {
    try {
      // Parse CSV line that may contain quoted strings
      const parts = parseCSVLine(line);

      if (parts.length >= 10) {
        const [
          appName,
          pid,
          title,
          x,
          y,
          width,
          height,
          isMinimized,
          isVisible,
          isMaximized,
        ] = parts;

        const windowAnchor = WindowAnchorSchema.parse({
          id: `${pid}-${title}`, // Simple ID generation
          title: title,
          appName: appName,
          x: Number.parseInt(x!, 10) || 0,
          y: Number.parseInt(y!, 10) || 0,
          width: Number.parseInt(width!, 10) || 100,
          height: Number.parseInt(height!, 10) || 100,
          isMinimized: isMinimized === "true",
          isMaximized: isMaximized === "true",
          isVisible: isVisible === "true",
          monitorId: "primary", // Will be derived properly later
        });

        windows.push(windowAnchor);
      }
    } catch (error) {
      console.warn(`Failed to parse window data line: ${line}`, error);
    }
  }

  return windows;
}

// Compare two window anchors based on their properties (excluding id and title)
export function compareWindowAnchors(
  a: WindowAnchor,
  b: WindowAnchor
): boolean {
  return (
    a.appName === b.appName &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.isMinimized === b.isMinimized &&
    a.isMaximized === b.isMaximized &&
    a.isVisible === b.isVisible &&
    a.monitorId === b.monitorId
  );
}
