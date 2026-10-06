import z from "zod/v4";

import { escapeAppleScriptString, runAppleScript } from "./applescript.ts";
import {
  getMonitorByCoordinates,
  getMonitors,
  toWindowCoordinates,
} from "./monitors.ts";
import type { AnchorMonitor } from "./monitors.ts";
import { checkPermission, getExecutableName } from "./permissions.ts";
import { clampBounds, parseCSVLine } from "./utils.ts";

export const AnchorWindowSchema = z.object({
  appName: z.string(),
  height: z.number(),
  id: z.string(),
  isMaximized: z.boolean(),
  isMinimized: z.boolean(),
  isVisible: z.boolean(),
  monitorId: z.string(),
  title: z.string(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

export type AnchorWindow = z.infer<typeof AnchorWindowSchema>;

/**
 * Tokenizes a window title by splitting on common separators.
 * Used for matching windows by shared title segments.
 * @param title The window title to tokenize
 * @returns Array of trimmed, non-empty tokens
 */
export function tokenizeTitle(title: string): string[] {
  if (!title) {
    return [];
  }

  // Split by common separators: dash, pipe, forward slash, em dash
  const tokens = title.split(/(?<=\s)-(?=\s)|[|/—]/);

  // Trim and filter out empty tokens
  return tokens.map((t) => t.trim()).filter((t) => t.length > 0);
}

/**
 * Matches a current window to a saved window in the layout using tokenized title matching.
 * @param currentWindow The current window to match
 * @param savedWindows Array of saved windows to match against
 * @param usedIndices Set of indices already matched (to avoid duplicate assignments)
 * @returns The matched saved window with its index, or null if no match found
 */
export function matchWindowToLayout(
  currentWindow: AnchorWindow,
  savedWindows: AnchorWindow[],
  usedIndices: Set<number>
): { window: AnchorWindow; index: number } | null {
  const currentTokens = tokenizeTitle(currentWindow.title);
  if (currentTokens.length === 0) {
    return null;
  }
  const appLabel = currentWindow.appName.toLowerCase();
  const currentContext = currentTokens.findLast(
    (token) => token.toLowerCase() !== appLabel
  );

  let bestMatch: AnchorWindow | null = null;
  let bestMatchIndex = -1;
  let bestMatchScore = 0;

  for (let i = 0; i < savedWindows.length; i += 1) {
    // Skip already-used windows
    if (usedIndices.has(i)) {
      continue;
    }

    const savedWindow = savedWindows[i]!;

    // Must match appName
    if (savedWindow.appName !== currentWindow.appName) {
      continue;
    }
    if (savedWindow.title === currentWindow.title) {
      return { index: i, window: savedWindow };
    }

    const savedTokens = tokenizeTitle(savedWindow.title);
    if (savedTokens.length === 0) {
      continue;
    }

    // Treat the last non-app title segment as context. Shared content or an
    // app label alone must not assign an unrelated window to a saved slot.
    const savedContext = savedTokens.findLast(
      (token) => token.toLowerCase() !== appLabel
    );
    if (!currentContext || currentContext !== savedContext) {
      continue;
    }

    // Count shared tokens
    const sharedTokens = currentTokens.filter(
      (token) => token.toLowerCase() !== appLabel && savedTokens.includes(token)
    );
    const sharedCount = sharedTokens.length;

    // No shared tokens = no match
    if (sharedCount === 0) {
      continue;
    }

    // Exact match (all tokens match) gets priority
    const isExactMatch =
      sharedCount === currentTokens.length &&
      sharedCount === savedTokens.length;

    if (isExactMatch) {
      // Return immediately on exact match
      return { index: i, window: savedWindow };
    }

    // Track best partial match by shared token count
    if (sharedCount > bestMatchScore) {
      bestMatchScore = sharedCount;
      bestMatch = savedWindow;
      bestMatchIndex = i;
    }
  }

  if (bestMatch) {
    return { index: bestMatchIndex, window: bestMatch };
  }
  return null;
}

/**
 * Gets the fallback position for a window when no direct match exists in the layout.
 * Returns the most common position for windows of the same app.
 * @param appName The app name to find fallback position for
 * @param savedWindows Array of saved windows
 * @returns The window with the most common position, or null if no windows of this app exist
 */
export function getFallbackPosition(
  appName: string,
  savedWindows: AnchorWindow[]
): AnchorWindow | null {
  const appWindows = savedWindows.filter((w) => w.appName === appName);
  if (appWindows.length === 0) {
    return null;
  }

  // Group by position (x, y, width, height), find most common
  const positionCounts = new Map<
    string,
    { count: number; window: AnchorWindow }
  >();

  for (const w of appWindows) {
    const key = `${w.x},${w.y},${w.width},${w.height}`;
    const existing = positionCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      positionCounts.set(key, { count: 1, window: w });
    }
  }

  // Return position with highest count (first encountered wins on tie due to stable sort)
  let bestEntry: { count: number; window: AnchorWindow } | null = null;
  for (const entry of positionCounts.values()) {
    if (!bestEntry || entry.count > bestEntry.count) {
      bestEntry = entry;
    }
  }

  return bestEntry?.window ?? null;
}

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

        const parsedWindow = AnchorWindowSchema.parse({
          appName,
          height: Math.trunc(Number(height)) || 100,
          id: `${pid}-${title}`, // Simple ID generation
          isMaximized: isMaximized === "true",
          isMinimized: isMinimized === "true",
          isVisible: isVisible === "true",
          monitorId: "primary", // Will be derived properly later
          title,
          width: Math.trunc(Number(width)) || 100,
          x: Math.trunc(Number(x)) || 0,
          y: Math.trunc(Number(y)) || 0,
        });

        windows.push(parsedWindow);
      }
    } catch (error) {
      console.warn(`Failed to parse window data line: ${line}`, error);
    }
  }

  return windows;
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
        return line.slice(0, commaIndex).trim();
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
  const monitorsToUse = toWindowCoordinates(monitors ?? (await getMonitors()));

  // const start = performance.now();
  // const mode = parallel ? "parallel" : "batched";

  try {
    const windows = parallel
      ? await getWindowsParallel()
      : await getWindowsBatched();

    // The batched listing swallows per-window AX failures, so an empty result
    // can mean "no windows" or "no Accessibility permission". Probe before
    // treating it as a real empty layout.
    if (windows.length === 0 && !(await checkPermission())) {
      throw new Error(
        "System Events got an error: osascript is not allowed assistive access"
      );
    }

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
    if (
      errorMessage.includes("assistive access") ||
      errorMessage.includes("not allowed")
    ) {
      throw new Error(
        `Permission denied: Please grant ${getExecutableName()} permission to control System Events in System Settings > Privacy & Security > Accessibility`,
        { cause: error }
      );
    }
    throw new Error(`Failed to list open windows: ${errorMessage}`, {
      cause: error,
    });
  }
}

/**
 * Represents a window move operation with current position and target position.
 */
interface WindowMoveOperation {
  currentWindow: AnchorWindow;
  targetPosition: AnchorWindow;
}

/**
 * Generate AppleScript for an app that moves windows by matching their current position.
 * This handles multiple windows with the same title correctly.
 */
function generateAppWindowsScript(
  appName: string,
  operations: WindowMoveOperation[],
  monitors: AnchorMonitor[]
): string {
  const escapedAppName = escapeAppleScriptString(appName);

  // Build position mappings: from current position to target position
  // Format: { currentX, currentY } -> { targetX, targetY, targetWidth, targetHeight }
  const positionMappings = operations.map((op) => {
    const targetMonitor =
      getMonitorByCoordinates(
        op.targetPosition.x,
        op.targetPosition.y,
        monitors
      ) || monitors[0]!;
    const clampedTarget = clampBounds(op.targetPosition, targetMonitor);

    return {
      currentX: op.currentWindow.x,
      currentY: op.currentWindow.y,
      targetHeight: clampedTarget.height,
      targetWidth: clampedTarget.width,
      targetX: clampedTarget.x,
      targetY: clampedTarget.y,
    };
  });

  // Generate AppleScript that iterates through all windows and matches by position.
  // Uses a `matched` flag so each window consumes at most one mapping.
  const positionChecks = positionMappings
    .map(
      (m, i) => `
        if not matched and not (item ${i + 1} of usedMappings) then
          if posX = ${m.currentX} and posY = ${m.currentY} then
            set position of w to {${m.targetX}, ${m.targetY}}
            set size of w to {${m.targetWidth}, ${m.targetHeight}}
            set item ${i + 1} of usedMappings to true
            set matched to true
          end if
        end if`
    )
    .join("\n");

  return `
    try
      set targetApp to first process whose name is "${escapedAppName}"
      tell targetApp
        set usedMappings to {${positionMappings.map(() => "false").join(", ")}}
        set allWindows to windows
        
        repeat with w in allWindows
          try
            set {posX, posY} to position of w
            set matched to false
${positionChecks}
          end try
        end repeat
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
 * Uses position-based matching to handle multiple windows with the same title.
 */
async function restoreAnchorWindowsParallel(
  operations: WindowMoveOperation[],
  monitors: AnchorMonitor[]
): Promise<void> {
  // Group by app name to handle multiple windows per app
  const operationsByApp = new Map<string, WindowMoveOperation[]>();
  for (const op of operations) {
    const { appName } = op.currentWindow;
    const existing = operationsByApp.get(appName) || [];
    existing.push(op);
    operationsByApp.set(appName, existing);
  }

  const promises = [...operationsByApp.entries()].map(
    async ([appName, appOperations]) => {
      try {
        const script = `
tell application "System Events"
${generateAppWindowsScript(appName, appOperations, monitors)}
end tell
        `.trim();
        await runAppleScript(script);
      } catch (error) {
        console.warn(`Failed to move windows for app "${appName}": ${error}`);
      }
    }
  );

  await Promise.all(promises);
}

/**
 * Apply window layout using batched execution (single osascript with all commands)
 * Uses position-based matching to handle multiple windows with the same title.
 */
async function restoreAnchorWindowsBatched(
  operations: WindowMoveOperation[],
  monitors: AnchorMonitor[]
): Promise<void> {
  // Group by app name to handle multiple windows per app
  const operationsByApp = new Map<string, WindowMoveOperation[]>();
  for (const op of operations) {
    const { appName } = op.currentWindow;
    const existing = operationsByApp.get(appName) || [];
    existing.push(op);
    operationsByApp.set(appName, existing);
  }

  const appScripts = [...operationsByApp.entries()].map(
    ([appName, appOperations]) =>
      generateAppWindowsScript(appName, appOperations, monitors)
  );

  const script = `
tell application "System Events"
${appScripts.join("\n")}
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
 * Iterates over currently open windows, matches them to saved layout, and positions them.
 * @param savedWindows Array of AnchorWindow objects from the saved layout
 * @param options Configuration options
 * @param options.parallel If true (default), uses parallel execution. If false, uses batched execution.
 */
export async function restoreAnchorWindows(
  savedWindows: AnchorWindow[],
  options: restoreAnchorWindowsOptions = {}
): Promise<void> {
  const { parallel = true } = options;

  if (savedWindows.length === 0) {
    return;
  }

  // Get current monitors to validate bounds
  const monitors = await getMonitors();

  // Get all currently open windows
  const currentWindows = await getWindows(monitors);
  const windowMonitors = toWindowCoordinates(monitors);

  // Match each current window to a saved window or fallback
  const usedSavedIndices = new Set<number>();
  const exactMatches = new Map<AnchorWindow, AnchorWindow>();
  for (const currentWindow of currentWindows) {
    const index = savedWindows.findIndex(
      (savedWindow, savedIndex) =>
        !usedSavedIndices.has(savedIndex) &&
        savedWindow.appName === currentWindow.appName &&
        savedWindow.title === currentWindow.title
    );
    if (index !== -1) {
      usedSavedIndices.add(index);
      exactMatches.set(currentWindow, savedWindows[index]!);
    }
  }
  const windowsToPosition: {
    currentWindow: AnchorWindow;
    targetPosition: AnchorWindow;
  }[] = [];

  for (const currentWindow of currentWindows) {
    const exactMatch = exactMatches.get(currentWindow);
    if (exactMatch) {
      windowsToPosition.push({ currentWindow, targetPosition: exactMatch });
      continue;
    }
    // Try to find a matching saved window
    const match = matchWindowToLayout(
      currentWindow,
      savedWindows,
      usedSavedIndices
    );

    if (match) {
      // Mark the matched saved window as used
      usedSavedIndices.add(match.index);
      windowsToPosition.push({
        currentWindow,
        targetPosition: match.window,
      });
    } else {
      // No match found, try fallback position
      const fallbackPosition = getFallbackPosition(
        currentWindow.appName,
        savedWindows
      );
      if (fallbackPosition) {
        windowsToPosition.push({
          currentWindow,
          targetPosition: fallbackPosition,
        });
      }
      // If no fallback, skip this window (app not in layout)
    }
  }

  if (windowsToPosition.length === 0) {
    return;
  }

  // Pass operations directly - the restore functions now handle
  // position-based matching to support multiple windows with same title
  if (parallel) {
    await restoreAnchorWindowsParallel(windowsToPosition, windowMonitors);
  } else {
    await restoreAnchorWindowsBatched(windowsToPosition, windowMonitors);
  }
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
        height: window.height,
        isMaximized: window.isMaximized,
        isMinimized: window.isMinimized,
        isVisible: window.isVisible,
        monitorId: window.monitorId,
        width: window.width,
        x: window.x,
        y: window.y,
      })
    )
    .toString(16);
}

// Compare two window anchors based on their properties (excluding id and title)
export function compareAnchorWindows(
  a: AnchorWindow,
  b: AnchorWindow
): boolean {
  return hashWindow(a) === hashWindow(b);
}
