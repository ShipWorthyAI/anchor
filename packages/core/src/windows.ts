import z from "zod/v4";

import {
  moveUnregisteredApp,
  readWindowsForUnregisteredApps,
} from "./accessibility.ts";
import { escapeAppleScriptString, runAppleScript } from "./applescript.ts";
import {
  getMonitorForBounds,
  sameDisplay,
  getMonitors,
  toWindowCoordinates,
} from "./monitors.ts";
import type { AnchorMonitor } from "./monitors.ts";
import { checkPermission, getExecutableName } from "./permissions.ts";
import { writeRestoreLog } from "./restore-log.ts";
import { clampBounds, parseCSVLine } from "./utils.ts";

export const AnchorWindowSchema = z.object({
  // System Events uses the executable name, while the Accessibility fallback
  // uses the display name. Accept both in live captures and existing anchors.
  appName: z
    .string()
    .overwrite((name) => (name === "DeviceHub" ? "Device Hub" : name)),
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

/** Match a captured window only to an unused saved window with the same app
 * and exact title. Shared title fragments do not establish window identity. */
export function matchWindowToLayout(
  currentWindow: AnchorWindow,
  savedWindows: AnchorWindow[],
  usedIndices: Set<number>
): { window: AnchorWindow; index: number } | null {
  const index = savedWindows.findIndex(
    (saved, savedIndex) =>
      !usedIndices.has(savedIndex) &&
      saved.appName === currentWindow.appName &&
      saved.title === currentWindow.title
  );
  return index === -1 ? null : { index, window: savedWindows[index]! };
}

/**
 * Gets the fallback position for a window when no direct match exists in the layout.
 * Returns the most common position for windows of the same app.
 * @param appName - The app name to find fallback position for
 * @param savedWindows - Array of saved windows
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

  // Prefer the most frequent bounds, then the larger layout. Keep stored order
  // only when both frequency and area tie.
  let bestEntry: { count: number; window: AnchorWindow } | null = null;
  for (const entry of positionCounts.values()) {
    if (
      !bestEntry ||
      entry.count > bestEntry.count ||
      (entry.count === bestEntry.count &&
        entry.window.width * entry.window.height >
          bestEntry.window.width * bestEntry.window.height)
    ) {
      bestEntry = entry;
    }
  }

  return bestEntry?.window ?? null;
}

// AppleScript helpers for escaping CSV fields so titles or process names
// containing quotes, backslashes, tabs, or newlines cannot break CSV rows or
// spoof UNREGISTERED lines.
const SANITIZE_FIELD_HELPERS = `
on replaceText(sourceText, searchText, replacementText)
  set oldDelims to AppleScript's text item delimiters
  set AppleScript's text item delimiters to searchText
  set textItems to every text item of sourceText
  set AppleScript's text item delimiters to replacementText
  set resultText to textItems as text
  set AppleScript's text item delimiters to oldDelims
  return resultText
end replaceText

on sanitizeField(rawText)
  if rawText is missing value then return ""
  set s to rawText as text
  set s to my replaceText(s, "\\\\", "\\\\\\\\")
  set s to my replaceText(s, "\\"", "\\\\\\"")
  set s to my replaceText(s, linefeed, " ")
  set s to my replaceText(s, return, " ")
  set s to my replaceText(s, tab, " ")
  return s
end sanitizeField`.trim();

// One Accessibility read per property for every window of a process. Per-window
// reads repeat that cost, and AXSubrole stalls some apps for seconds. Arc is the
// app whose nonstandard AXUnknown entries have to be filtered out. Bulk `visible
// of windows` returns missing value, so the fast path reports windows as visible.
const WINDOW_CSV_LINE = `set safeProcName to my sanitizeField(procName)
            set safeWinTitle to my sanitizeField(winTitle)
            set safeWinSubrole to my sanitizeField(winSubrole)
            set windowLine to "\\"" & safeProcName & "\\", " & procId & ", \\"" & safeWinTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax & ", " & safeWinSubrole
            set end of outputLines to windowLine`;

function collectProcessWindows(ref: string): string {
  return `
      set procName to name of ${ref}
      set procId to unix id of ${ref}
      set collected to false
      try
        set titles to name of windows of ${ref}
        set positions to position of windows of ${ref}
        set sizes to size of windows of ${ref}
        if (count of titles) is (count of positions) and (count of titles) is (count of sizes) then set collected to true
      end try
      if collected then
        set minimizedFlags to {}
        try
          set minimizedFlags to value of attribute "AXMinimized" of windows of ${ref}
        end try
        set maximizedFlags to {}
        try
          set maximizedFlags to value of attribute "AXFullScreen" of windows of ${ref}
        end try
        set subroles to {}
        -- AXSubrole of every window stalls some apps for many seconds.
        -- Arc is the app that publishes AXUnknown internals we must drop.
        if procName is "Arc" then
          try
            set subroles to value of attribute "AXSubrole" of windows of ${ref}
          end try
        end if
        repeat with windowIndex from 1 to count of titles
          try
            set i to windowIndex as integer
            set winTitle to item i of titles
            set {posX, posY} to item i of positions
            set {sizeX, sizeY} to item i of sizes
            set isMin to false
            set isVis to true
            set isMax to false
            set winSubrole to ""
            try
              set isMin to item i of minimizedFlags
            end try
            try
              set isMax to item i of maximizedFlags
            end try
            try
              set winSubrole to item i of subroles
            end try
            ${WINDOW_CSV_LINE}
          end try
        end repeat
      else
        repeat with w in windows of ${ref}
          try
            set {posX, posY} to position of w
            set {sizeX, sizeY} to size of w
            set winTitle to name of w
            set winSubrole to ""
            try
              set winSubrole to value of attribute "AXSubrole" of w
            end try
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
            ${WINDOW_CSV_LINE}
          end try
        end repeat
      end if`.trim();
}

// Batched script: fetches all windows from all processes in a single call.
// Geometry is read once per process. A failed bulk read falls back to per-window
// reads so one inaccessible window does not drop the rest of that app.
const GET_WINDOWS_BATCHED = `
${SANITIZE_FIELD_HELPERS}

tell application "System Events"
  set outputLines to {}
  set allProcs to every process whose background only is false

  repeat with proc in allProcs
    try
      -- Nested apps such as Xcode's Device Hub can have unix id 0 here.
      -- Their windows still exist; the caller reads those separately.
      if unix id of proc is 0 then
        set end of outputLines to "UNREGISTERED" & tab & displayed name of proc
      end if
    end try
    try
${collectProcessWindows("proc")}
    end try
  end repeat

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
      if procId is 0 then
        set end of outputLines to "UNREGISTERED" & tab & displayed name of proc
      end if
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
${SANITIZE_FIELD_HELPERS}

tell application "System Events"
  set outputLines to {}
  try
    set targetProc to first process whose name is "${escapedName}"
${collectProcessWindows("targetProc")}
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
interface WindowCensus {
  unregisteredAppNames: string[];
  windows: AnchorWindow[];
}

function parseWindowData(rawData: string): AnchorWindow[] {
  const windows: AnchorWindow[] = [];

  // Split by newlines to get individual window records
  const lines = rawData.split("\n").filter((line) => line.trim());

  for (const line of lines) {
    try {
      // Parse CSV line that may contain quoted strings
      const parts = parseCSVLine(line);

      // AXUnknown entries (for example Arc internals) are not desktop windows.
      if (parts[10] === "AXUnknown") {
        continue;
      }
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

function parseWindowCensus(rawData: string): WindowCensus {
  const unregisteredAppNames: string[] = [];
  const windowLines: string[] = [];
  for (const line of rawData.split("\n")) {
    if (line.startsWith("UNREGISTERED\t")) {
      const appName = line.slice("UNREGISTERED\t".length).trim();
      if (appName) {
        unregisteredAppNames.push(appName);
      }
    } else if (line.trim()) {
      windowLines.push(line);
    }
  }
  return {
    unregisteredAppNames,
    windows: parseWindowData(windowLines.join("\n")),
  };
}

/**
 * Get windows using batched execution (single AppleScript)
 */
async function getWindowsBatched(): Promise<WindowCensus> {
  const result = await runAppleScript(GET_WINDOWS_BATCHED.trim());
  return parseWindowCensus(result);
}

/**
 * Get windows using parallel execution (fetch processes, then query each in parallel)
 */
async function getWindowsParallel(): Promise<WindowCensus> {
  // First, get the list of all foreground processes
  const processesResult = await runAppleScript(GET_PROCESSES.trim());
  const processLines = processesResult
    .split("\n")
    .filter((line) => line.trim());
  const unregisteredAppNames = processLines.flatMap((line) => {
    if (!line.startsWith("UNREGISTERED\t")) {
      return [];
    }
    const appName = line.slice("UNREGISTERED\t".length).trim();
    return appName ? [appName] : [];
  });

  const processNames = processLines
    .filter((line) => !line.startsWith("UNREGISTERED\t"))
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
  return { unregisteredAppNames, windows: results.flat() };
}

/**
 * Get the list of currently open windows using AppleScript
 * @param monitors - Optional array of monitors to use for coordinate mapping
 * @param options - Configuration options
 * @param options.parallel - If true, uses parallel execution. If false (default), uses batched execution.
 * @returns Promise resolving to array of AnchorWindow objects
 */
export async function getWindows(
  monitors?: AnchorMonitor[] | Promise<AnchorMonitor[]>,
  options: GetAnchorWindowsOptions = {}
): Promise<AnchorWindow[]> {
  const { parallel = false } = options;

  try {
    // Start the window census and monitor lookup together. Passing an
    // already-started monitor promise lets callers overlap the two osascripts.
    const census = parallel ? getWindowsParallel() : getWindowsBatched();
    const monitorList = Promise.resolve(monitors ?? getMonitors());
    const [resolvedMonitors, listed] = await Promise.all([monitorList, census]);
    const unregistered = await readWindowsForUnregisteredApps(
      listed.unregisteredAppNames
    );
    const windows = [
      ...listed.windows,
      ...unregistered.flatMap((window) => {
        const parsed = AnchorWindowSchema.safeParse({
          ...window,
          id: `${window.pid}-${window.title}`,
          isVisible: true,
          monitorId: "primary",
        });
        return parsed.success ? [parsed.data] : [];
      }),
    ];
    const monitorsToUse = toWindowCoordinates(resolvedMonitors);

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
      const monitor = getMonitorForBounds(window, monitorsToUse);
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
    if (
      errorMessage.includes("assistive access") ||
      errorMessage.includes("not allowed")
    ) {
      throw new Error(
        `Permission denied: Please grant ${getExecutableName()} permission to control System Events in System Settings > Privacy & Security > Accessibility`,
        { cause: error }
      );
    }
    if (errorMessage.includes("Failed to get monitor information")) {
      throw error;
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
  monitor: AnchorMonitor;
}

type WindowBounds = Pick<AnchorWindow, "x" | "y" | "width" | "height">;
type RestoreLog = (
  event: string,
  details: Record<string, unknown>
) => Promise<void>;

function withinRestoreTolerance(
  current: WindowBounds,
  target: WindowBounds
): boolean {
  // Position tolerance is relative to the target window's dimensions, so zero
  // and negative desktop coordinates have the same meaningful 1% tolerance.
  const xTolerance = Math.max(1, target.width * 0.01);
  const yTolerance = Math.max(1, target.height * 0.01);
  return (
    Math.abs(current.x - target.x) <= xTolerance &&
    Math.abs(current.y - target.y) <= yTolerance &&
    Math.abs(current.width - target.width) <= xTolerance &&
    Math.abs(current.height - target.height) <= yTolerance
  );
}

function boundsMatch(currentWindow: AnchorWindow): string {
  return `posX = ${currentWindow.x} and posY = ${currentWindow.y} and sizeX = ${currentWindow.width} and sizeY = ${currentWindow.height}`;
}

function generateAppWindowsScript(
  appName: string,
  operations: WindowMoveOperation[],
  allOperations: WindowMoveOperation[]
): string {
  // Resolve Device Hub by bundle ID so its saved display name can also be used
  // when System Events registers it under the executable name.
  const processFilter =
    appName === "Device Hub"
      ? 'bundle identifier is "com.apple.dt.Devices" and unix id is not 0'
      : `name is "${escapeAppleScriptString(appName)}"`;
  const missingValues = operations.map(() => "missing value").join(", ");
  // Match against one snapshot of names, positions, and sizes. Repeating
  // Accessibility reads once per candidate per window is what makes restore slow.
  // The snapshot has to read the `windows` specifier. Evaluating that specifier
  // into a list makes `name of allWindows` fail.
  const resolveWindows = operations
    .map(
      ({ currentWindow }, index) => `
        repeat with windowIndex from 1 to count of windowNames
          if (item ${index + 1} of resolvedWindows is missing value) and (usedWindows does not contain windowIndex) then
            set i to windowIndex as integer
            set candidate to item i of allWindows
            set candidateName to item i of windowNames
            set {posX, posY} to item i of windowPositions
            set {sizeX, sizeY} to item i of windowSizes
            set candidateSubrole to ""
            try
              set candidateSubrole to item i of windowSubroles
            end try
            if candidateSubrole is not "AXUnknown" and candidateName is "${escapeAppleScriptString(currentWindow.title)}" and ${boundsMatch(currentWindow)} then
              set item ${index + 1} of resolvedWindows to candidate
              set item ${index + 1} of matchedIndices to i
              set end of usedWindows to i
            end if
          end if
        end repeat`
    )
    .join("\n");
  // Titles can change while a browser loads. After reserving every exact match,
  // accept a changed title only when one remaining desktop window has the
  // captured bounds. Ambiguous windows still fail rather than moving a sibling.
  const resolveChangedTitles = operations
    .map(
      ({ currentWindow }, index) => `
        if item ${index + 1} of resolvedWindows is missing value then
          set matchingIndices to {}
          repeat with windowIndex from 1 to count of windowNames
            if usedWindows does not contain windowIndex then
              set i to windowIndex as integer
              set {posX, posY} to item i of windowPositions
              set {sizeX, sizeY} to item i of windowSizes
              set candidateSubrole to ""
              try
                set candidateSubrole to item i of windowSubroles
              end try
              if candidateSubrole is not "AXUnknown" and ${boundsMatch(currentWindow)} then
                set end of matchingIndices to i
              end if
            end if
          end repeat
          if count of matchingIndices is 1 then
            set matchedIndex to item 1 of matchingIndices
            set item ${index + 1} of resolvedWindows to item matchedIndex of allWindows
            set item ${index + 1} of matchedIndices to matchedIndex
            set end of usedWindows to matchedIndex
          end if
        end if`
    )
    .join("\n");
  const moves = operations
    .map((operation, index) => {
      const sequence = allOperations.indexOf(operation) + 1;
      const target = operation.targetPosition;
      const monitorRight = operation.monitor.x + operation.monitor.width;
      const monitorBottom = operation.monitor.y + operation.monitor.height;
      return `
        -- restore window ${sequence}
        try
          set w to item ${index + 1} of resolvedWindows
          set matchedIndex to item ${index + 1} of matchedIndices
          if w is missing value or matchedIndex is missing value then error "Captured window was not found"
          set {cachedX, cachedY} to item matchedIndex of windowPositions
          set {cachedWidth, cachedHeight} to item matchedIndex of windowSizes
          if cachedX is ${target.x} and cachedY is ${target.y} and cachedWidth is ${target.width} and cachedHeight is ${target.height} then
            set end of restoreResults to "moved,${sequence}," & cachedX & "," & cachedY & "," & cachedWidth & "," & cachedHeight
          else
            if cachedX is not ${target.x} or cachedY is not ${target.y} then
              set position of w to {${target.x}, ${target.y}}
            end if
            if cachedWidth is not ${target.width} or cachedHeight is not ${target.height} then
              if settable of attribute "AXSize" of w then
                set size of w to {${target.width}, ${target.height}}
              end if
            end if
            set {acceptedWidth, acceptedHeight} to size of w
            set restoreKind to "moved"
            if acceptedWidth is not ${target.width} or acceptedHeight is not ${target.height} then set restoreKind to "constrained"
            set targetX to ${target.x}
            set targetY to ${target.y}
            -- Keep an app's constrained size on the intended monitor.
            if targetX + acceptedWidth > ${monitorRight} then set targetX to ${monitorRight} - acceptedWidth
            if targetY + acceptedHeight > ${monitorBottom} then set targetY to ${monitorBottom} - acceptedHeight
            if targetX < ${operation.monitor.x} then set targetX to ${operation.monitor.x}
            if targetY < ${operation.monitor.y} then set targetY to ${operation.monitor.y}
            if targetX is not ${target.x} or targetY is not ${target.y} then
              set position of w to {targetX, targetY}
            end if
            set {actualX, actualY} to position of w
            set {actualWidth, actualHeight} to size of w
            set end of restoreResults to restoreKind & ",${sequence}," & actualX & "," & actualY & "," & actualWidth & "," & actualHeight
          end if
        on error errorMessage number errorNumber
          set end of restoreResults to "error,${sequence}," & errorNumber & "," & errorMessage
        end try`;
    })
    .join("\n");
  return `
    try
      set targetApp to first process whose ${processFilter}
      tell targetApp
        set allWindows to windows
        set snapshotReady to false
        try
          set windowNames to name of windows
          set windowPositions to position of windows
          set windowSizes to size of windows
          if (count of windowNames) is (count of windowPositions) and (count of windowNames) is (count of windowSizes) and (count of windowNames) is (count of allWindows) then set snapshotReady to true
        end try
        if snapshotReady is false then
          set windowNames to {}
          set windowPositions to {}
          set windowSizes to {}
          set windowElements to {}
          set sourceCount to count of allWindows
          repeat with windowIndex from 1 to sourceCount
            set i to windowIndex as integer
            try
              set w to item i of allWindows
              set end of windowNames to name of w
              set end of windowPositions to position of w
              set end of windowSizes to size of w
              set end of windowElements to item i of allWindows
            end try
          end repeat
          set allWindows to windowElements
        end if
        set windowSubroles to {}
        if name is "Arc" then
          try
            set windowSubroles to value of attribute "AXSubrole" of windows
          end try
        end if
        set usedWindows to {}
        set resolvedWindows to {${missingValues}}
        set matchedIndices to {${missingValues}}
${resolveWindows}
${resolveChangedTitles}
${moves}
      end tell
    on error errorMessage number errorNumber
      set end of restoreResults to "error,0," & errorNumber & "," & errorMessage
    end try`;
}

function verifyMovementResult(
  result: string[] | undefined,
  operation: WindowMoveOperation
) {
  const actual =
    result?.[0] === "moved" || result?.[0] === "constrained"
      ? {
          x: Number(result[2]),
          y: Number(result[3]),
          width: Number(result[4]),
          height: Number(result[5]),
        }
      : undefined;
  const constrained = result?.[0] === "constrained";
  const effectiveTarget =
    constrained && actual
      ? {
          ...operation.targetPosition,
          ...clampBounds(
            {
              ...operation.targetPosition,
              width: actual.width,
              height: actual.height,
            },
            operation.monitor
          ),
          width: actual.width,
          height: actual.height,
        }
      : operation.targetPosition;
  const verified =
    actual &&
    actual.width > 0 &&
    actual.height > 0 &&
    Object.values(actual).every(Number.isFinite) &&
    withinRestoreTolerance(actual, effectiveTarget);
  let error: string | undefined;
  if (!verified) {
    if (result?.[0] === "error") {
      error = result.slice(2).join(",");
    } else if (actual) {
      error = "Window did not reach its target bounds";
    } else {
      error = "No movement result returned";
    }
  }
  return { actual, effectiveTarget, verified, constrained, error };
}

async function checkMovementResults(
  output: string,
  operations: WindowMoveOperation[],
  allOperations: WindowMoveOperation[],
  record: RestoreLog
): Promise<AnchorWindow[]> {
  const adjustedWindows: AnchorWindow[] = [];
  const lines = output.split("\n").map((line) => line.split(","));
  const appFailure = lines.find(
    (line) => line[0] === "error" && line[1] === "0"
  );
  if (appFailure) {
    throw new Error(appFailure.slice(2).join(","));
  }
  const failures: string[] = [];
  const entries: Promise<void>[] = [];
  for (const operation of operations) {
    const sequence = allOperations.indexOf(operation) + 1;
    const result = lines.find((line) => Number(line[1]) === sequence);
    const { actual, effectiveTarget, verified, constrained, error } =
      verifyMovementResult(result, operation);
    let event = "window.failed";
    if (verified) {
      event = constrained ? "window.constrained" : "window.moved";
    }
    entries.push(
      record(event, {
        sequence,
        appName: operation.currentWindow.appName,
        title: operation.currentWindow.title,
        before: operation.currentWindow,
        target: operation.targetPosition,
        actual,
        effectiveTarget,
        error,
      })
    );
    if (verified && constrained) {
      adjustedWindows.push({
        ...operation.currentWindow,
        ...actual,
        monitorId: operation.monitor.id,
      });
    }
    if (error) {
      failures.push(`${operation.currentWindow.title}: ${error}`);
    }
  }
  await Promise.all(entries);
  if (failures.length) {
    throw new Error(failures.join("; "));
  }
  return adjustedWindows;
}

async function applyWindowOperations(
  operations: WindowMoveOperation[],
  parallel: boolean,
  record: RestoreLog
): Promise<AnchorWindow[]> {
  const groups = new Map<string, WindowMoveOperation[]>();
  for (const operation of operations) {
    const name = operation.currentWindow.appName;
    const group = groups.get(name) ?? [];
    group.push(operation);
    groups.set(name, group);
  }
  const batches = parallel ? [...groups.values()] : [operations];
  const results = await Promise.allSettled(
    batches.map(async (batch) => {
      if (batch.length === 0) {
        return [];
      }
      const names = new Set(
        batch.map((operation) => operation.currentWindow.appName)
      );
      const scripts = [...names].map((name) =>
        generateAppWindowsScript(name, groups.get(name)!, operations)
      );
      const script = `
tell application "System Events"
  set restoreResults to {}
${scripts.join("\n")}
  set AppleScript's text item delimiters to linefeed
  set output to restoreResults as string
  set AppleScript's text item delimiters to ""
  return output
end tell`.trim();
      try {
        await record("native.start", {
          apps: [...names],
          windowsCount: batch.length,
        });
        const output = await runAppleScript(script);
        const [appName] = [...names];
        if (
          names.size === 1 &&
          appName &&
          output.split("\n").some((line) => line.startsWith("error,0,"))
        ) {
          const moved = await moveUnregisteredApp(
            appName,
            batch.map((operation) => ({
              current: operation.currentWindow,
              monitor: operation.monitor,
              sequence: operations.indexOf(operation) + 1,
              target: operation.targetPosition,
              title: operation.currentWindow.title,
            }))
          );
          if (moved !== null) {
            return await checkMovementResults(moved, batch, operations, record);
          }
        }
        return await checkMovementResults(output, batch, operations, record);
      } catch (error) {
        await record("native.failed", {
          apps: [...names],
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    })
  );
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length) {
    throw new Error(failures.map((result) => String(result.reason)).join("; "));
  }
  return results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );
}

interface RestoreEvent {
  event: string;
  details: Record<string, unknown>;
}

function planWindowRestore(
  currentWindows: AnchorWindow[],
  savedWindows: AnchorWindow[],
  monitors: AnchorMonitor[]
) {
  const commonBounds = new Map<string, AnchorWindow>();
  const events: RestoreEvent[] = [];
  for (const appName of new Set(savedWindows.map((window) => window.appName))) {
    const common = getFallbackPosition(appName, savedWindows)!;
    commonBounds.set(appName, common);
    events.push({
      event: "app.fallback",
      details: { appName, target: common, tieBreak: "largest-area" },
    });
  }
  const unlisted: WindowMoveOperation[] = [];
  const listed: WindowMoveOperation[] = [];
  const usedSavedIndices = new Set<number>();
  for (const currentWindow of currentWindows) {
    const match = matchWindowToLayout(
      currentWindow,
      savedWindows,
      usedSavedIndices
    );
    if (match) {
      usedSavedIndices.add(match.index);
    }
    const target = match?.window ?? commonBounds.get(currentWindow.appName);
    if (!target) {
      events.push({
        event: "window.ignored",
        details: {
          appName: currentWindow.appName,
          title: currentWindow.title,
          reason: "App is not in the anchor",
        },
      });
      continue;
    }
    const monitor = getMonitorForBounds(target, monitors) ?? monitors[0];
    if (!monitor) {
      throw new Error("No connected monitor is available");
    }
    const targetPosition = { ...target, ...clampBounds(target, monitor) };
    const withinTolerance = withinRestoreTolerance(
      currentWindow,
      targetPosition
    );
    events.push({
      event: "window.classified",
      details: {
        appName: currentWindow.appName,
        title: currentWindow.title,
        classification: match ? "listed" : "unlisted",
        before: currentWindow,
        configuredTarget: target,
        target: targetPosition,
        withinTolerance,
        action: withinTolerance ? "skip" : "move",
      },
    });
    if (withinTolerance) {
      continue;
    }
    (match ? listed : unlisted).push({
      currentWindow,
      targetPosition,
      monitor,
    });
  }
  return { unlisted, listed, events };
}

function remapSavedWindows(
  windows: AnchorWindow[],
  savedMonitors: AnchorMonitor[],
  currentMonitors: AnchorMonitor[]
): AnchorWindow[] {
  const savedDisplays = toWindowCoordinates(savedMonitors);
  return windows.map((window) => {
    // Older anchors can have stale monitorId values; geometry is authoritative.
    const saved = getMonitorForBounds(window, savedDisplays);
    const current =
      saved && currentMonitors.find((monitor) => sameDisplay(saved, monitor));
    if (!saved || !current) {
      return window;
    }
    return {
      ...window,
      x: current.x + window.x - saved.x,
      y: current.y + window.y - saved.y,
      monitorId: current.id,
    };
  });
}

async function executeRestorePhase(
  phase: string,
  operations: WindowMoveOperation[],
  parallel: boolean,
  record: RestoreLog
) {
  await record("phase.start", { phase, windowsCount: operations.length });
  try {
    const adjustedWindows = await applyWindowOperations(
      operations,
      parallel,
      record
    );
    await record("phase.complete", { phase, windowsCount: operations.length });
    return { adjustedWindows, error: undefined };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await record("phase.failed", { phase, error: message });
    return { adjustedWindows: [], error: message };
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

export interface restoreAnchorWindowsOptions {
  /** Anchor name recorded in restore diagnostics. */
  anchorName?: string;
  /** Saved display geometry used to preserve monitor-relative placement. */
  savedMonitors?: AnchorMonitor[];
  /** Run apps in parallel within each restore phase. Defaults to true. */
  parallel?: boolean;
  /** Restrict restoration to this live window. */
  currentWindow?: AnchorWindow;
}

function selectCurrentWindow(windows: AnchorWindow[], snapshot: AnchorWindow) {
  const candidates = windows.filter(
    (window) =>
      window.id === snapshot.id &&
      window.appName === snapshot.appName &&
      window.title === snapshot.title
  );
  const matches =
    candidates.length === 1
      ? candidates
      : candidates.filter(
          (window) => hashWindow(window) === hashWindow(snapshot)
        );
  if (matches.length !== 1) {
    throw new Error(
      "The selected window is no longer available or is ambiguous. Refresh and try again."
    );
  }
  return matches;
}

/** Move unlisted windows to their app's common bounds, then restore listed
 * windows. Both phases leave a window in place when it is already within 1%
 * of its target bounds. */
export async function restoreAnchorWindows(
  savedWindows: AnchorWindow[],
  options: restoreAnchorWindowsOptions = {}
) {
  const restoreId = crypto.randomUUID();
  let eventIndex = 0;
  const record: RestoreLog = async (event, details) => {
    eventIndex += 1;
    await writeRestoreLog({ restoreId, eventIndex, event, ...details });
  };
  await record("restore.start", {
    anchorName: options.anchorName,
    savedWindowsCount: savedWindows.length,
    parallel: options.parallel ?? true,
  });
  try {
    if (savedWindows.length === 0) {
      await record("restore.complete", { movedCount: 0 });
      return { adjustedWindows: [] as AnchorWindow[] };
    }
    const monitorsPromise = getMonitors();
    const liveWindows = await getWindows(monitorsPromise);
    const monitors = await monitorsPromise;
    const currentWindows = options.currentWindow
      ? selectCurrentWindow(liveWindows, options.currentWindow)
      : liveWindows;
    const windowMonitors = toWindowCoordinates(monitors);
    await record("restore.snapshot", {
      monitors: windowMonitors,
      currentWindows,
      savedWindows,
      savedMonitors: options.savedMonitors,
    });
    const mappedWindows = remapSavedWindows(
      savedWindows,
      options.savedMonitors ?? [],
      windowMonitors
    );
    const plan = planWindowRestore(
      currentWindows,
      mappedWindows,
      windowMonitors
    );
    await Promise.all(
      plan.events.map(async ({ event, details }) => record(event, details))
    );
    // These awaits deliberately preserve the requested unlisted-then-listed order.
    const phases = [
      await executeRestorePhase(
        "unlisted",
        plan.unlisted,
        options.parallel ?? true,
        record
      ),
      await executeRestorePhase(
        "listed",
        plan.listed,
        options.parallel ?? true,
        record
      ),
    ];
    const failures = phases.flatMap((phase) =>
      phase.error ? [phase.error] : []
    );
    const adjustedWindows = phases.flatMap((phase) => phase.adjustedWindows);
    if (failures.length) {
      throw new Error(
        `Some windows could not be restored (${restoreId}). See ~/.anchor/logs/restore.jsonl. ${failures.join("; ")}`
      );
    }
    await record("restore.complete", {
      movedCount: plan.unlisted.length + plan.listed.length,
      unlistedCount: plan.unlisted.length,
      listedCount: plan.listed.length,
      adjustedCount: adjustedWindows.length,
    });
    return { adjustedWindows };
  } catch (error) {
    await record("restore.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

// Compare two window anchors based on their properties (excluding id and title)
export function compareAnchorWindows(
  a: AnchorWindow,
  b: AnchorWindow
): boolean {
  return hashWindow(a) === hashWindow(b);
}
