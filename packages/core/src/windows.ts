import z from "zod/v4";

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
          set winSubrole to ""
          try
            set winSubrole to value of attribute "AXSubrole" of w
          end try
          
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
          set windowLine to "\\"" & procName & "\\", " & procId & ", \\"" & winTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax & ", " & winSubrole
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
        
        set windowLine to "\\"" & procName & "\\", " & procId & ", \\"" & winTitle & "\\", " & posX & ", " & posY & ", " & sizeX & ", " & sizeY & ", " & isMin & ", " & isVis & ", " & isMax & ", " & winSubrole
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

function generateAppWindowsScript(
  appName: string,
  operations: WindowMoveOperation[],
  allOperations: WindowMoveOperation[]
): string {
  const resolveWindows = operations
    .map(
      ({ currentWindow }, index) => `
        repeat with windowIndex from 1 to count of allWindows
          if (item ${index + 1} of resolvedWindows is missing value) and (usedWindows does not contain windowIndex) then
            set candidate to item windowIndex of allWindows
            try
              set {posX, posY} to position of candidate
              set {sizeX, sizeY} to size of candidate
              set candidateSubrole to ""
              try
                set candidateSubrole to value of attribute "AXSubrole" of candidate
              end try
              if candidateSubrole is not "AXUnknown" and name of candidate is "${escapeAppleScriptString(currentWindow.title)}" and posX = ${currentWindow.x} and posY = ${currentWindow.y} and sizeX = ${currentWindow.width} and sizeY = ${currentWindow.height} then
                set item ${index + 1} of resolvedWindows to candidate
                set end of usedWindows to windowIndex as integer
              end if
            end try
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
          repeat with windowIndex from 1 to count of allWindows
            if usedWindows does not contain windowIndex then
              set candidate to item windowIndex of allWindows
              try
                set {posX, posY} to position of candidate
                set {sizeX, sizeY} to size of candidate
                set candidateSubrole to ""
                try
                  set candidateSubrole to value of attribute "AXSubrole" of candidate
                end try
                if candidateSubrole is not "AXUnknown" and posX = ${currentWindow.x} and posY = ${currentWindow.y} and sizeX = ${currentWindow.width} and sizeY = ${currentWindow.height} then
                  set end of matchingIndices to windowIndex as integer
                end if
              end try
            end if
          end repeat
          if count of matchingIndices is 1 then
            set matchedIndex to item 1 of matchingIndices
            set item ${index + 1} of resolvedWindows to item matchedIndex of allWindows
            set end of usedWindows to matchedIndex
          end if
        end if`
    )
    .join("\n");
  const moves = operations
    .map((operation, index) => {
      const sequence = allOperations.indexOf(operation) + 1;
      const target = operation.targetPosition;
      return `
        -- restore window ${sequence}
        try
          set w to item ${index + 1} of resolvedWindows
          if w is missing value then error "Captured window was not found"
          set position of w to {${target.x}, ${target.y}}
          if settable of attribute "AXSize" of w then
            set size of w to {${target.width}, ${target.height}}
          end if
          set {acceptedWidth, acceptedHeight} to size of w
          set restoreKind to "moved"
          if acceptedWidth is not ${target.width} or acceptedHeight is not ${target.height} then set restoreKind to "constrained"
          set targetX to ${target.x}
          set targetY to ${target.y}
          -- Keep an app's constrained size on the intended monitor.
          if targetX + acceptedWidth > ${operation.monitor.x + operation.monitor.width} then set targetX to ${operation.monitor.x + operation.monitor.width} - acceptedWidth
          if targetY + acceptedHeight > ${operation.monitor.y + operation.monitor.height} then set targetY to ${operation.monitor.y + operation.monitor.height} - acceptedHeight
          if targetX < ${operation.monitor.x} then set targetX to ${operation.monitor.x}
          if targetY < ${operation.monitor.y} then set targetY to ${operation.monitor.y}
          set position of w to {targetX, targetY}
          set {actualX, actualY} to position of w
          set {actualWidth, actualHeight} to size of w
          set end of restoreResults to restoreKind & ",${sequence}," & actualX & "," & actualY & "," & actualWidth & "," & actualHeight
        on error errorMessage number errorNumber
          set end of restoreResults to "error,${sequence}," & errorNumber & "," & errorMessage
        end try`;
    })
    .join("\n");
  return `
    try
      set targetApp to first process whose name is "${escapeAppleScriptString(appName)}"
      tell targetApp
        set allWindows to windows
        set usedWindows to {}
        set resolvedWindows to {${operations.map(() => "missing value").join(", ")}}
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
        action: match && withinTolerance ? "skip" : "move",
      },
    });
    if (match && withinTolerance) {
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

export interface restoreAnchorWindowsOptions {
  /** Anchor name recorded in restore diagnostics. */
  anchorName?: string;
  /** Saved display geometry used to preserve monitor-relative placement. */
  savedMonitors?: AnchorMonitor[];
  /** Run apps in parallel within each restore phase. Defaults to true. */
  parallel?: boolean;
}

/** Move unlisted windows to their app's common bounds, then restore listed
 * windows only when they are outside a 1% tolerance of their saved bounds. */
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
    const monitors = await getMonitors();
    const currentWindows = await getWindows(monitors);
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
