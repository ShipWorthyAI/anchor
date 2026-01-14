// Core SDK for anchor - placeholder during bootstrap phase
// This will contain the main services: monitorService, windowService, stateService

// AppleScript execution
export { runAppleScript } from "./applescript.ts";
// Monitor service
export {
  getMonitorAnchorByCoordinates,
  getMonitorAnchors,
  hashMonitorAnchors,
} from "./monitors.ts";
// Permission service
export {
  checkPermission,
  getPermissionInstructions,
  openAccessibilityPreferences,
} from "./permissions.ts";
// Storage service
export {
  list,
  load,
  remove,
  save,
} from "./storage.ts";
// Core types
export type {
  LayoutAnchor,
  MonitorAnchor,
  WindowAnchor,
} from "./types.ts";
// Utility functions
export { clampBounds, generateLayoutName } from "./utils.ts";
// Window service
export {
  type ApplyWindowAnchorsOptions,
  applyWindowAnchors,
  compareWindowAnchors,
  type GetWindowAnchorsOptions,
  getWindowAnchors,
} from "./windows.ts";
