import { dlopen, FFIType, ptr } from "bun:ffi";

const kCFStringEncodingUTF8 = 0x08_00_01_00;
const kCFNumberSInt32Type = 3;
const kCFNumberDoubleType = 13;
const kAXValueTypeCGPoint = 1;
const kAXValueTypeCGSize = 2;

/** A window System Events did not enumerate, read from the Accessibility API. */
export interface UnregisteredWindow {
  appName: string;
  height: number;
  isMaximized: boolean;
  isMinimized: boolean;
  pid: number;
  title: string;
  width: number;
  x: number;
  y: number;
}

export interface AccessibilityMove {
  current: { height: number; width: number; x: number; y: number };
  monitor: { height: number; width: number; x: number; y: number };
  sequence: number;
  target: { height: number; width: number; x: number; y: number };
  title: string;
}

type NativePointer = bigint | number;

interface Native {
  AXUIElementCopyAttributeValue: (
    element: NativePointer,
    attribute: NativePointer,
    value: NativePointer
  ) => number;
  AXUIElementCreateApplication: (pid: number) => NativePointer;
  AXUIElementIsAttributeSettable: (
    element: NativePointer,
    attribute: NativePointer,
    settable: NativePointer
  ) => number;
  AXUIElementSetAttributeValue: (
    element: NativePointer,
    attribute: NativePointer,
    value: NativePointer
  ) => number;
  AXValueCreate: (type: number, value: NativePointer) => NativePointer;
  AXValueGetType: (value: NativePointer) => number;
  AXValueGetValue: (
    value: NativePointer,
    type: number,
    valuePtr: NativePointer
  ) => boolean;
  CFArrayGetCount: (array: NativePointer) => bigint;
  CFArrayGetValueAtIndex: (
    array: NativePointer,
    index: bigint
  ) => NativePointer;
  CFBooleanGetTypeID: () => bigint;
  CFBooleanGetValue: (value: NativePointer) => boolean;
  CFDictionaryGetValue: (
    dictionary: NativePointer,
    key: NativePointer
  ) => NativePointer;
  CFGetTypeID: (value: NativePointer) => bigint;
  CFNumberGetTypeID: () => bigint;
  CFNumberGetValue: (
    number: NativePointer,
    type: number,
    value: NativePointer
  ) => boolean;
  CFRelease: (value: NativePointer) => void;
  CFStringCreateWithCString: (
    allocator: NativePointer | null,
    value: string,
    encoding: number
  ) => NativePointer;
  CFStringGetCString: (
    value: NativePointer,
    buffer: NativePointer,
    size: bigint,
    encoding: number
  ) => boolean;
  CGWindowListCopyWindowInfo: (
    option: number,
    relativeToWindow: number
  ) => NativePointer;
}

const coreFoundationSymbols = {
  CFArrayGetCount: {
    args: [FFIType.ptr],
    returns: FFIType.i64,
  },
  CFArrayGetValueAtIndex: {
    args: [FFIType.ptr, FFIType.i64],
    returns: FFIType.ptr,
  },
  CFBooleanGetTypeID: { args: [], returns: FFIType.u64 },
  CFBooleanGetValue: { args: [FFIType.ptr], returns: FFIType.bool },
  CFDictionaryGetValue: {
    args: [FFIType.ptr, FFIType.ptr],
    returns: FFIType.ptr,
  },
  CFGetTypeID: { args: [FFIType.ptr], returns: FFIType.u64 },
  CFNumberGetTypeID: { args: [], returns: FFIType.u64 },
  CFNumberGetValue: {
    args: [FFIType.ptr, FFIType.i32, FFIType.ptr],
    returns: FFIType.bool,
  },
  CFRelease: { args: [FFIType.ptr], returns: FFIType.void },
  CFStringCreateWithCString: {
    args: [FFIType.ptr, FFIType.cstring, FFIType.u32],
    returns: FFIType.ptr,
  },
  CFStringGetCString: {
    args: [FFIType.ptr, FFIType.ptr, FFIType.i64, FFIType.u32],
    returns: FFIType.bool,
  },
} as const;

const coreGraphicsSymbols = {
  CGWindowListCopyWindowInfo: {
    args: [FFIType.u32, FFIType.u32],
    returns: FFIType.ptr,
  },
} as const;

const accessibilitySymbols = {
  AXUIElementCopyAttributeValue: {
    args: [FFIType.ptr, FFIType.ptr, FFIType.ptr],
    returns: FFIType.i32,
  },
  AXUIElementCreateApplication: {
    args: [FFIType.i32],
    returns: FFIType.ptr,
  },
  AXUIElementIsAttributeSettable: {
    args: [FFIType.ptr, FFIType.ptr, FFIType.ptr],
    returns: FFIType.i32,
  },
  AXUIElementSetAttributeValue: {
    args: [FFIType.ptr, FFIType.ptr, FFIType.ptr],
    returns: FFIType.i32,
  },
  AXValueCreate: {
    args: [FFIType.u32, FFIType.ptr],
    returns: FFIType.ptr,
  },
  AXValueGetType: {
    args: [FFIType.ptr],
    returns: FFIType.u32,
  },
  AXValueGetValue: {
    args: [FFIType.ptr, FFIType.u32, FFIType.ptr],
    returns: FFIType.bool,
  },
} as const;

let nativeApi: Native | null | undefined;
const strings = new Map<string, NativePointer>();

function pointer(
  value: NativePointer | null | undefined
): NativePointer | null {
  if (value === null || value === undefined || value === 0 || value === 0n) {
    return null;
  }
  return value;
}

function loadNative(): Native | null {
  if (nativeApi !== undefined) {
    return nativeApi;
  }
  try {
    const coreFoundation = dlopen(
      "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation",
      coreFoundationSymbols
    );
    const coreGraphics = dlopen(
      "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics",
      coreGraphicsSymbols
    );
    const accessibility = dlopen(
      "/System/Library/Frameworks/ApplicationServices.framework/Frameworks/HIServices.framework/HIServices",
      accessibilitySymbols
    );
    nativeApi = {
      ...coreFoundation.symbols,
      ...coreGraphics.symbols,
      ...accessibility.symbols,
    } as Native;
  } catch (error) {
    console.warn("Accessibility window fallback is unavailable", error);
    nativeApi = null;
  }
  return nativeApi;
}

function cfString(native: Native, value: string): NativePointer {
  const existing = strings.get(value);
  if (existing) {
    return existing;
  }
  const created = pointer(
    native.CFStringCreateWithCString(null, value, kCFStringEncodingUTF8)
  );
  if (!created) {
    throw new Error(`Failed to create string ${value}`);
  }
  strings.set(value, created);
  return created;
}

function readString(native: Native, value: NativePointer | null): string {
  if (!value) {
    return "";
  }
  const buffer = new Uint8Array(4096);
  const ok = native.CFStringGetCString(
    value,
    ptr(buffer),
    BigInt(buffer.length),
    kCFStringEncodingUTF8
  );
  if (!ok) {
    return "";
  }
  const end = buffer.indexOf(0);
  return new TextDecoder().decode(
    end === -1 ? buffer : buffer.subarray(0, end)
  );
}

function readNumber(
  native: Native,
  value: NativePointer | null,
  type: number
): number | null {
  if (!value) {
    return null;
  }
  const out =
    type === kCFNumberDoubleType ? new Float64Array(1) : new Int32Array(1);
  const ok = native.CFNumberGetValue(value, type, ptr(out));
  return ok ? out[0]! : null;
}

function readBoolean(native: Native, value: NativePointer | null): boolean {
  if (!value) {
    return false;
  }
  if (native.CFGetTypeID(value) === native.CFBooleanGetTypeID()) {
    return native.CFBooleanGetValue(value);
  }
  return readNumber(native, value, kCFNumberSInt32Type) === 1;
}

function copyAttribute(
  native: Native,
  element: NativePointer,
  name: string
): NativePointer | null {
  const out = new BigUint64Array(1);
  const error = native.AXUIElementCopyAttributeValue(
    element,
    cfString(native, name),
    ptr(out)
  );
  if (error !== 0) {
    return null;
  }
  return pointer(out[0]);
}

function release(native: Native, value: NativePointer | null) {
  if (value) {
    native.CFRelease(value);
  }
}

function readGeometry(
  native: Native,
  value: NativePointer | null,
  type: number
): [number, number] | null {
  if (!value || native.AXValueGetType(value) !== type) {
    return null;
  }
  const components = new Float64Array(2);
  if (!native.AXValueGetValue(value, type, ptr(components))) {
    return null;
  }
  return [Math.trunc(components[0]!), Math.trunc(components[1]!)];
}

function ownerPids(native: Native, appName: string): number[] {
  const info = pointer(native.CGWindowListCopyWindowInfo(0, 0));
  if (!info) {
    return [];
  }
  const pids = new Set<number>();
  try {
    const count = Number(native.CFArrayGetCount(info));
    for (let index = 0; index < count; index += 1) {
      const dictionary = pointer(
        native.CFArrayGetValueAtIndex(info, BigInt(index))
      );
      if (!dictionary) {
        continue;
      }
      const name = readString(
        native,
        pointer(
          native.CFDictionaryGetValue(
            dictionary,
            cfString(native, "kCGWindowOwnerName")
          )
        )
      );
      if (name !== appName) {
        continue;
      }
      const pid = readNumber(
        native,
        pointer(
          native.CFDictionaryGetValue(
            dictionary,
            cfString(native, "kCGWindowOwnerPID")
          )
        ),
        kCFNumberSInt32Type
      );
      if (pid && pid > 0) {
        pids.add(pid);
      }
    }
  } finally {
    release(native, info);
  }
  return [...pids];
}

function readProcessWindows(
  native: Native,
  pid: number,
  appName: string
): UnregisteredWindow[] {
  const application = pointer(native.AXUIElementCreateApplication(pid));
  if (!application) {
    return [];
  }
  const windows: UnregisteredWindow[] = [];
  const windowList = copyAttribute(native, application, "AXWindows");
  try {
    if (!windowList) {
      return [];
    }
    const count = Number(native.CFArrayGetCount(windowList));
    for (let index = 0; index < count; index += 1) {
      const element = pointer(
        native.CFArrayGetValueAtIndex(windowList, BigInt(index))
      );
      if (!element) {
        continue;
      }
      const titleValue = copyAttribute(native, element, "AXTitle");
      const subroleValue = copyAttribute(native, element, "AXSubrole");
      const positionValue = copyAttribute(native, element, "AXPosition");
      const sizeValue = copyAttribute(native, element, "AXSize");
      const minimizedValue = copyAttribute(native, element, "AXMinimized");
      const maximizedValue = copyAttribute(native, element, "AXFullScreen");
      try {
        const subrole = readString(native, subroleValue);
        const position = readGeometry(
          native,
          positionValue,
          kAXValueTypeCGPoint
        );
        const size = readGeometry(native, sizeValue, kAXValueTypeCGSize);
        if (subrole === "AXUnknown" || !position || !size) {
          continue;
        }
        windows.push({
          appName,
          height: size[1],
          isMaximized: readBoolean(native, maximizedValue),
          isMinimized: readBoolean(native, minimizedValue),
          pid,
          title: readString(native, titleValue),
          width: size[0],
          x: position[0],
          y: position[1],
        });
      } finally {
        release(native, titleValue);
        release(native, subroleValue);
        release(native, positionValue);
        release(native, sizeValue);
        release(native, minimizedValue);
        release(native, maximizedValue);
      }
    }
  } finally {
    release(native, windowList);
    release(native, application);
  }
  return windows;
}

/**
 * Read windows for foreground apps whose System Events process has no PID.
 * Launch Services can lose the PID of an app nested in another bundle, which
 * makes `windows of process` empty while the window server still owns them.
 * @param appNames - Displayed names reported for those processes
 */
export async function readWindowsForUnregisteredApps(
  appNames: readonly string[]
): Promise<UnregisteredWindow[]> {
  const names = [
    ...new Set(appNames.map((name) => name.trim()).filter(Boolean)),
  ];
  if (names.length === 0) {
    return [];
  }
  const native = loadNative();
  if (!native) {
    return [];
  }
  const windows: UnregisteredWindow[] = [];
  for (const appName of names) {
    try {
      for (const pid of ownerPids(native, appName)) {
        windows.push(...readProcessWindows(native, pid, appName));
      }
    } catch (error) {
      console.warn(`Failed to read windows for ${appName}`, error);
    }
  }
  return windows;
}

interface LiveWindow {
  element: NativePointer;
  height: number;
  subrole: string;
  title: string;
  used: boolean;
  width: number;
  x: number;
  y: number;
}

function snapshotWindows(
  native: Native,
  pid: number
): { dispose: () => void; windows: LiveWindow[] } {
  const application = pointer(native.AXUIElementCreateApplication(pid));
  const windowList = application
    ? copyAttribute(native, application, "AXWindows")
    : null;
  const windows: LiveWindow[] = [];
  if (windowList) {
    const count = Number(native.CFArrayGetCount(windowList));
    for (let index = 0; index < count; index += 1) {
      const element = pointer(
        native.CFArrayGetValueAtIndex(windowList, BigInt(index))
      );
      if (!element) {
        continue;
      }
      const titleValue = copyAttribute(native, element, "AXTitle");
      const subroleValue = copyAttribute(native, element, "AXSubrole");
      const positionValue = copyAttribute(native, element, "AXPosition");
      const sizeValue = copyAttribute(native, element, "AXSize");
      const position = readGeometry(native, positionValue, kAXValueTypeCGPoint);
      const size = readGeometry(native, sizeValue, kAXValueTypeCGSize);
      if (position && size) {
        windows.push({
          element,
          height: size[1],
          subrole: readString(native, subroleValue),
          title: readString(native, titleValue),
          used: false,
          width: size[0],
          x: position[0],
          y: position[1],
        });
      }
      release(native, titleValue);
      release(native, subroleValue);
      release(native, positionValue);
      release(native, sizeValue);
    }
  }
  return {
    // Window elements are owned by this array. Keep it alive until the move
    // finishes reading and writing them.
    dispose: () => {
      release(native, windowList);
      release(native, application);
    },
    windows,
  };
}

function setGeometry(
  native: Native,
  element: NativePointer,
  attribute: "AXPosition" | "AXSize",
  first: number,
  second: number
): number {
  const components = new Float64Array([first, second]);
  const type =
    attribute === "AXPosition" ? kAXValueTypeCGPoint : kAXValueTypeCGSize;
  const value = pointer(native.AXValueCreate(type, ptr(components)));
  if (!value) {
    return -1;
  }
  try {
    return native.AXUIElementSetAttributeValue(
      element,
      cfString(native, attribute),
      value
    );
  } finally {
    release(native, value);
  }
}

function isSettable(
  native: Native,
  element: NativePointer,
  attribute: string
): boolean {
  const flag = new Uint8Array(1);
  const error = native.AXUIElementIsAttributeSettable(
    element,
    cfString(native, attribute),
    ptr(flag)
  );
  return error === 0 && flag[0] === 1;
}

function boundsMatch(
  window: Pick<LiveWindow, "height" | "width" | "x" | "y">,
  bounds: { height: number; width: number; x: number; y: number }
): boolean {
  return (
    window.x === bounds.x &&
    window.y === bounds.y &&
    window.width === bounds.width &&
    window.height === bounds.height
  );
}

function findLiveWindow(
  windows: LiveWindow[],
  move: AccessibilityMove
): LiveWindow | undefined {
  const available = windows.filter(
    (window) => !window.used && window.subrole !== "AXUnknown"
  );
  const exact = available.find(
    (window) => window.title === move.title && boundsMatch(window, move.current)
  );
  if (exact) {
    return exact;
  }
  const sameBounds = available.filter((window) =>
    boundsMatch(window, move.current)
  );
  if (sameBounds.length !== 1) {
    return undefined;
  }
  const [onlyMatch] = sameBounds;
  return onlyMatch;
}

function failure(sequence: number, error: number, message: string): string {
  return `error,${sequence},${error},${message}`;
}

function keepOnMonitor(
  target: AccessibilityMove["target"],
  monitor: AccessibilityMove["monitor"],
  width: number,
  height: number
): { height: number; width: number; x: number; y: number } {
  let { x, y } = target;
  const {
    height: monitorHeight,
    width: monitorWidth,
    x: monitorX,
    y: monitorY,
  } = monitor;
  const monitorRight = monitorX + monitorWidth;
  const monitorBottom = monitorY + monitorHeight;
  if (x + width > monitorRight) {
    x = monitorRight - width;
  }
  if (y + height > monitorBottom) {
    y = monitorBottom - height;
  }
  if (x < monitorX) {
    x = monitorX;
  }
  if (y < monitorY) {
    y = monitorY;
  }
  return { height, width, x, y };
}

function readBounds(
  native: Native,
  element: NativePointer
): { height: number; width: number; x: number; y: number } | null {
  const positionValue = copyAttribute(native, element, "AXPosition");
  const sizeValue = copyAttribute(native, element, "AXSize");
  const position = readGeometry(native, positionValue, kAXValueTypeCGPoint);
  const size = readGeometry(native, sizeValue, kAXValueTypeCGSize);
  release(native, positionValue);
  release(native, sizeValue);
  if (!position || !size) {
    return null;
  }
  return { height: size[1], width: size[0], x: position[0], y: position[1] };
}

function moveOne(
  native: Native,
  windows: LiveWindow[],
  move: AccessibilityMove
): string {
  const match = findLiveWindow(windows, move);
  if (!match) {
    return failure(move.sequence, -1, "Captured window was not found");
  }
  match.used = true;
  const { target } = move;
  if (boundsMatch(match, target)) {
    return `moved,${move.sequence},${match.x},${match.y},${match.width},${match.height}`;
  }
  if (match.x !== target.x || match.y !== target.y) {
    const error = setGeometry(
      native,
      match.element,
      "AXPosition",
      target.x,
      target.y
    );
    if (error !== 0) {
      return failure(move.sequence, error, "Failed to set window position");
    }
  }
  if (
    (match.width !== target.width || match.height !== target.height) &&
    isSettable(native, match.element, "AXSize")
  ) {
    const error = setGeometry(
      native,
      match.element,
      "AXSize",
      target.width,
      target.height
    );
    if (error !== 0) {
      return failure(move.sequence, error, "Failed to set window size");
    }
  }
  const accepted = readBounds(native, match.element);
  if (!accepted) {
    return failure(move.sequence, -1, "Failed to read window size");
  }
  const constrained =
    accepted.width !== target.width || accepted.height !== target.height;
  const fitted = constrained
    ? keepOnMonitor(target, move.monitor, accepted.width, accepted.height)
    : target;
  if (fitted.x !== target.x || fitted.y !== target.y) {
    const error = setGeometry(
      native,
      match.element,
      "AXPosition",
      fitted.x,
      fitted.y
    );
    if (error !== 0) {
      return failure(move.sequence, error, "Failed to set window position");
    }
  }
  const actual = readBounds(native, match.element);
  if (!actual) {
    return failure(move.sequence, -1, "Failed to read window bounds");
  }
  const restoreKind = constrained ? "constrained" : "moved";
  return `${restoreKind},${move.sequence},${actual.x},${actual.y},${actual.width},${actual.height}`;
}

/**
 * Move windows for an app System Events cannot address.
 * Returns null when the app has no window-server windows under this name.
 * @param appName - Displayed application name
 * @param moves - Windows to move, in restore sequence order
 */
export async function moveUnregisteredApp(
  appName: string,
  moves: readonly AccessibilityMove[]
): Promise<string | null> {
  const native = loadNative();
  if (!native || moves.length === 0) {
    return null;
  }
  try {
    const pids = ownerPids(native, appName);
    if (pids.length === 0) {
      return null;
    }
    const snapshots = pids.map((pid) => snapshotWindows(native, pid));
    try {
      const windows = snapshots.flatMap((snapshot) => snapshot.windows);
      if (windows.length === 0) {
        return null;
      }
      return moves.map((move) => moveOne(native, windows, move)).join("\n");
    } finally {
      for (const snapshot of snapshots) {
        snapshot.dispose();
      }
    }
  } catch (error) {
    console.warn(`Failed to move windows for ${appName}`, error);
    return null;
  }
}
