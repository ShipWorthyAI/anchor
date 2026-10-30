// Core SDK for anchor - placeholder during bootstrap phase
// This will contain the main services: monitorService, windowService, stateService

// Layout service
export {
  Anchor,
  type AnchorConfig,
  AnchorConfigSchema,
  getAnchor,
  getAnchors,
} from "./anchors.ts";
export { captureCurrentLayout, type CurrentLayout } from "./capture.ts";
export { mergeCapturedLayout } from "./layout-merge.ts";
export { type AnchorLocation, AnchorLocationSchema } from "./location.ts";
// Monitor service
export {
  type AnchorMonitor,
  AnchorMonitorSchema,
  getMonitors,
} from "./monitors.ts";
// Permission service
export {
  checkPermission,
  getPermissionInstructions,
  openAccessibilityPreferences,
  promptAccessibility,
} from "./permissions.ts";
// Window service
export {
  type AnchorWindow,
  AnchorWindowSchema,
  getWindows,
  hashWindow,
} from "./windows.ts";
