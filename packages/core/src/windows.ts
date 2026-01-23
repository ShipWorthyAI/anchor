import z from "zod/v4";
import { escapeAppleScriptString, runAppleScript } from "./applescript.ts";
import {
  type AnchorMonitor,
  getMonitorByCoordinates,
  getMonitors,
} from "./monitors.ts";
import { clampBounds, parseCSVLine } from "./utils.ts";

export const AnchorWindowSchema = z.object({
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

export type AnchorWindow = z.infer<typeof AnchorWindowSchema>;

// Batched script: fetches all windows from all processes in a single call
const GET_WINDOWS_BATCHED = `
tell application "System Events"
  set outputLines to {}
  set allProcs to every process whose background only is false
  
  repeat with proc in allProcs
    try
      set procName to name of proc
      set procId to unix id of proc
      set procWindows to windows of proc
      
      repeat with w in procWindows
        try
          -- Batch property access: get position, size, and name together
          set {posX, posY} to position of w
          set {sizeX, sizeY} to size of w
          set winTitle to name of w
          
          -- Get accessibility attributes in one batch where possible
          -- Default values for properties that may not be supported
          set isMin to false
          set isVis to true
          set isMax to false
          
          try
            set isMin to value of attribute "AXMinimized" of w
          end try
          
          try
            set isVis to visible of w
          end try
          
          try
            set isMax to value of attribute "AXFullScreen" of w
          end try
          
          -- Format as comma-separated values with quoted strings
          set windowLine to "\\"" & procName & "\\", " & procId & ", \\"" & winTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax
          set end of outputLines to windowLine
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

// Script to get list of foreground processes (name and pid)
const GET_PROCESSES = `
tell application "System Events"
  set outputLines to {}
  set allProcs to every process whose background only is false
  
  repeat with proc in allProcs
    try
      set procName to name of proc
      set procId to unix id of proc
      set end of outputLines to procName & "," & procId
    end try
  end repeat
  
  set AppleScript's text item delimiters to "\\n"
  set output to outputLines as string
  set AppleScript's text item delimiters to ""
  
  return output
end tell
  `;

// Script to get windows for a specific process by name
function getWindowsForProcessScript(processName: string): string {
  const escapedName = escapeAppleScriptString(processName);
  return `
tell application "System Events"
  set outputLines to {}
  try
    set targetProc to first process whose name is "${escapedName}"
    set procName to name of targetProc
    set procId to unix id of targetProc
    set procWindows to windows of targetProc
    
    repeat with w in procWindows
      try
        set {posX, posY} to position of w
        set {sizeX, sizeY} to size of w
        set winTitle to name of w
        
        set isMin to false
        set isVis to true
        set isMax to false
        
        try
          set isMin to value of attribute "AXMinimized" of w
        end try
        
        try
          set isVis to visible of w
        end try
        
        try
          set isMax to value of attribute "AXFullScreen" of w
        end try
        
        set windowLine to "\\"" & procName & "\\", " & procId & ", \\"" & winTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax
        set end of outputLines to windowLine
      end try
    end repeat
  end try
  
  set AppleScript's text item delimiters to "\\n"
  set output to outputLines as string
  set AppleScript's text item delimiters to ""
  
  return output
end tell
  `.trim();
}

export interface GetAnchorWindowsOptions {
  /**
   * If true, uses parallel execution (fetches process list, then queries each process in parallel).
   * If false, uses batched execution (single AppleScript fetches all windows).
   * Default: false (batched)
   */
  parallel?: boolean;
}

/**
 * Get windows using batched execution (single AppleScript)
 */
async function getWindowsBatched(): Promise<AnchorWindow[]> {
  const result = await runAppleScript(GET_WINDOWS_BATCHED.trim());
  return parseWindowData(result);
}

/**
 * Get windows using parallel execution (fetch processes, then query each in parallel)
 */
async function getWindowsParallel(): Promise<AnchorWindow[]> {
  // First, get the list of all foreground processes
  const processesResult = await runAppleScript(GET_PROCESSES.trim());
  const processLines = processesResult
    .split("\n")
    .filter((line) => line.trim());

  const processNames = processLines
    .map((line) => {
      const commaIndex = line.lastIndexOf(",");
      if (commaIndex > 0) {
        return line.substring(0, commaIndex).trim();
      }
      return null;
    })
    .filter((name): name is string => name !== null);

  // Query each process in parallel
  const results = await Promise.all(
    processNames.map(async (processName) => {
      try {
        const script = getWindowsForProcessScript(processName);
        const result = await runAppleScript(script);
        return parseWindowData(result);
      } catch {
        // Process may have exited, skip it
        return [];
      }
    })
  );

  // Flatten results
  return results.flat();
}

/**
 * Get the list of currently open windows using AppleScript
 * @param monitors Optional array of monitors to use for coordinate mapping
 * @param options Configuration options
 * @param options.parallel If true, uses parallel execution. If false (default), uses batched execution.
 * @returns Promise resolving to array of AnchorWindow objects
 */
export async function getWindows(
  monitors?: AnchorMonitor[],
  options: GetAnchorWindowsOptions = {}
): Promise<AnchorWindow[]> {
  const { parallel = false } = options;
  const monitorsToUse = monitors ? monitors : await getMonitors();

  // const start = performance.now();
  // const mode = parallel ? "parallel" : "batched";

  try {
    const windows = parallel
      ? await getWindowsParallel()
      : await getWindowsBatched();

    // Assign proper monitorId based on window coordinates
    for (const window of windows) {
      const monitor = getMonitorByCoordinates(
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

    // const elapsed = performance.now() - start;
    // console.log(
    //   `[getWindows] ${mode} execution found ${windows.length} windows: ${elapsed.toFixed(2)}ms`
    // );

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
 * Generate AppleScript command for positioning a single window
 */
function generateWindowScript(
  window: AnchorWindow,
  monitors: AnchorMonitor[]
): string {
  const targetMonitor =
    getMonitorByCoordinates(window.x, window.y, monitors) || monitors[0]!;
  const clampedBounds = clampBounds(window, targetMonitor);
  const escapedTitle = escapeAppleScriptString(window.title);
  const escapedAppName = escapeAppleScriptString(window.appName);

  return `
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
}

/**
 * Generate a per-window command block for batched execution (no outer tell block)
 */
function generateWindowCommandBlock(
  window: AnchorWindow,
  monitors: AnchorMonitor[]
): string {
  const targetMonitor =
    getMonitorByCoordinates(window.x, window.y, monitors) || monitors[0]!;
  const clampedBounds = clampBounds(window, targetMonitor);
  const escapedTitle = escapeAppleScriptString(window.title);
  const escapedAppName = escapeAppleScriptString(window.appName);

  return `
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
    end try`;
}

export interface restoreAnchorWindowsOptions {
  /**
   * If true, uses parallel execution (Promise.all with separate osascript processes).
   * If false, uses batched execution (single osascript with all commands).
   * Default: true (parallel)
   */
  parallel?: boolean;
}

/**
 * Apply window layout using parallel execution (Promise.all with separate osascript processes)
 */
async function restoreAnchorWindowsParallel(
  anchors: AnchorWindow[],
  monitors: AnchorMonitor[]
): Promise<void> {
  const promises = anchors.map(async (window) => {
    try {
      const script = generateWindowScript(window, monitors);
      await runAppleScript(script);
    } catch (error) {
      console.warn(
        `Failed to move window "${window.title}" for app "${window.appName}": ${error}`
      );
    }
  });

  await Promise.all(promises);
}

/**
 * Apply window layout using batched execution (single osascript with all commands)
 */
async function restoreAnchorWindowsBatched(
  anchors: AnchorWindow[],
  monitors: AnchorMonitor[]
): Promise<void> {
  const windowCommands = anchors.map((window) =>
    generateWindowCommandBlock(window, monitors)
  );

  const script = `
tell application "System Events"
${windowCommands.join("\n")}
end tell
  `.trim();

  try {
    await runAppleScript(script);
  } catch (error) {
    console.warn(`Failed to apply window layout: ${error}`);
  }
}

/**
 * Apply a window layout by moving and resizing windows to their specified positions.
 * @param anchors Array of AnchorWindow objects with target positions
 * @param options Configuration options
 * @param options.parallel If true (default), uses parallel execution. If false, uses batched execution.
 */
export async function restoreAnchorWindows(
  anchors: AnchorWindow[],
  options: restoreAnchorWindowsOptions = {}
): Promise<void> {
  const { parallel = true } = options;

  if (anchors.length === 0) {
    return;
  }

  // Get current monitors to validate bounds
  const monitors = await getMonitors();

  // const start = performance.now();
  // const mode = parallel ? "parallel" : "batched";

  if (parallel) {
    await restoreAnchorWindowsParallel(anchors, monitors);
  } else {
    await restoreAnchorWindowsBatched(anchors, monitors);
  }

  // const elapsed = performance.now() - start;
  // console.log(
  //   `[restoreAnchorWindows] ${mode} execution for ${anchors.length} windows: ${elapsed.toFixed(2)}ms`
  // );
}

/**
 * Parse the AppleScript output into AnchorWindow objects
 */
function parseWindowData(rawData: string): AnchorWindow[] {
  const windows: AnchorWindow[] = [];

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

        const AnchorWindow = AnchorWindowSchema.parse({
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

        windows.push(AnchorWindow);
      }
    } catch (error) {
      console.warn(`Failed to parse window data line: ${line}`, error);
    }
  }

  return windows;
}

// Compare two window anchors based on their properties (excluding id and title)
export function compareAnchorWindows(
  a: AnchorWindow,
  b: AnchorWindow
): boolean {
  return hashWindow(a) === hashWindow(b);
}

/**
 * Creates a deterministic hash from window properties.
 * This is used to quickly identify if the window configuration has changed.
 */
export function hashWindow(window: AnchorWindow): string {
  return Bun.hash
    .xxHash32(
      JSON.stringify({
        appName: window.appName,
        x: window.x,
        y: window.y,
        width: window.width,
        height: window.height,
        isMinimized: window.isMinimized,
        isMaximized: window.isMaximized,
        isVisible: window.isVisible,
        monitorId: window.monitorId,
      })
    )
    .toString(16);
}
