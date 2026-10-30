# `@shipworthy/anchor`

TypeScript SDK that powers the [Anchor](https://github.com/shipworthyai/anchor) ecosystem. Import it in your own scripts or applications to programmatically query monitors, inspect window positions, and persist/restore layouts.

> The SDK is **macOS-only** for now – it relies on AppleScript under the hood. A cross-platform backend is on the roadmap.

---

## Install

```bash
bun install @shipworthy/anchor
# or
pnpm install @shipworthy/anchor
```

Because we publish ES Modules, make sure your `package.json` has `"type": "module"` **or** use dynamic `import()`.

## API Overview

```ts
import {
  restoreAnchorWindows,
  checkPermission,
  getMonitors,
  getWindows,
  list,
  load,
  remove,
  save,
} from "@shipworthy/anchor";

// 0. Check/request accessibility permissions
const hasPermission = await checkPermission();
if (!hasPermission) {
  console.error("Please grant accessibility permissions and try again");
  process.exit(1);
}

// 1. Capture current anchors and save them
const monitors = await getMonitors();
const windows = await getWindows();
await save({
  name: "my-setup",
  timestamp: new Date(),
  monitors,
  windows,
});

// 2. Restore later
const anchor = await load("my-setup");
await restoreAnchorWindows(anchor.windows);
```

### Services

• **windowService** – List open windows and move/resize them.  
• **stateService** – Save / load layouts to `~/.anchor/states`.  
• **permissionService** – Check and request macOS accessibility permissions.  
• **utils** – Hashing, auto-naming & bounds-clamping helpers.

Additional services (monitorService, native provider bindings) will land in future minor versions.

## macOS Permissions

Anchor requires accessibility permissions to read window information and control window positions. The SDK provides helper functions:

```ts
import { checkPermission } from "@shipworthy/anchor";

// Check if permissions are granted
const hasPermission = await checkPermission();
```

## Development

```bash
# Unit tests
bun test --filter @shipworthy/anchor
```

## License

[MIT](../../LICENSE)

## Features

- Window state management (position, size, monitor)
- Monitor detection and multi-monitor support
- Layout persistence and restoration
- Permission checking for macOS accessibility

## Window Restoration Behavior

Anchor matches saved windows by the exact app name and window title. A different title is an unlisted window, even if part of its title is shared with a saved window.

Restore captures all current windows and plans the complete layout before moving anything. Unlisted windows move first, to the most common saved position and size for their app. When frequencies tie, the larger saved window area wins; stored order is used only when area also ties. Listed windows move afterwards. A window already within 1% of its target stays put, whether it is listed or unlisted: horizontal position and width use 1% of the target width; vertical position and height use 1% of the target height, with a minimum of one pixel. Apps absent from the anchor are left in place.

Native moves resolve windows using their captured title and bounds, then report their actual resulting bounds. Failed placements raise an error. App-constrained sizes are verified at the intended position, recorded as `window.constrained`, and returned by `anchor.restore()` in `adjustedWindows`. Restoration uses saved monitor-relative offsets after display IDs or arrangements change. `anchor.matchesMonitors(monitors)` compares physical displays using stable UUIDs, with a model/resolution/scale fallback for legacy anchors. Structured logs include a restore ID, event order, captured layouts, classification, targets, native results, and failures in `~/.anchor/logs/restore.jsonl` and console output.

## Saving an individual window

`anchor.saveWindow(currentWindow, currentMonitor, savedWindow?)` updates the selected saved window or appends a new one when no saved window is supplied. It updates the referenced monitor and last-saved timestamp, preserves unrelated windows and monitors, and keeps the anchor's existing location. A stale or unrelated saved-window selection is rejected.

## Saving an existing anchor

`anchor.applyCapturedLayout(monitors, windows)` merges a live capture into an existing anchor. Call it when updating a saved name, then `await anchor.save()`. Windows for apps that are open are taken from the capture, including new titles. Windows for apps that are not open stay. The merged monitors include every current display, plus a saved display that matches no current display when a preserved window still uses it. A preserved window whose display is the same physical monitor takes that monitor's current id. Saving a new name stores the capture unchanged. `save()` still refreshes the anchor's location.
