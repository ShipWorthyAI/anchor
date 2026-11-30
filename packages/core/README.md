# `@shipworthy/anchor`

TypeScript SDK that powers the [Anchor](https://github.com/ShipWorthyAI/anchor) ecosystem. Import it in your own scripts or applications to programmatically query monitors, inspect open windows, and save or restore layouts on macOS.

## Requirements

- **macOS 13 or later on Apple Silicon**
- **[Bun](https://bun.sh) runtime** (the SDK uses `bun:ffi` and `Bun.*` APIs to talk to native macOS frameworks and manage local files)
- **macOS Accessibility permission** for the host process (terminal or app)

## Install

```bash
bun add @shipworthy/anchor
```

Because `@shipworthy/anchor` publishes ES Modules, ensure your `package.json` has `"type": "module"` or use dynamic `import()`.

## API Overview

```ts
import {
  Anchor,
  captureCurrentLayout,
  checkPermission,
  getAnchor,
  getAnchors,
  getMonitors,
  getWindows,
  hashWindow,
  mergeCapturedLayout,
  openAccessibilityPreferences,
  promptAccessibility,
} from "@shipworthy/anchor";

// 1. Check macOS Accessibility permissions
const hasPermission = await checkPermission();
if (!hasPermission) {
  await openAccessibilityPreferences();
  console.error("Please grant Accessibility permissions and try again.");
  process.exit(1);
}

// 2. Capture the current monitors and windows, then save an anchor
const { monitors, windows } = await captureCurrentLayout();
const anchor = new Anchor({
  name: "my-setup",
  monitors,
  windows,
});
await anchor.save();

// 3. List anchors matching the connected monitors
const currentMonitors = await getMonitors();
const matchingAnchors = await getAnchors({ monitors: currentMonitors });
console.log(matchingAnchors.map((item) => item.name));

// 4. Load and restore an anchor later
const saved = await getAnchor("my-setup");
await saved.restore();
```

### Main Exports

- **`Anchor`** – Class representing a saved layout (`save()`, `restore()`, `rename()`, `remove()`, `saveWindow()`, `removeWindow()`, `applyCapturedLayout()`, `matchesMonitors()`, `Anchor.load()`, `Anchor.remove()`, `Anchor.getFilePath()`).
- **`getAnchor(name)` / `getAnchors(filter?)`** – Load one or more anchors from `~/.anchor/anchors`, optionally filtered by `name`, `monitors`, or `windows`.
- **`captureCurrentLayout()`** – Verify Accessibility access and capture current `{ monitors, windows }` (refuses an empty window capture).
- **`getMonitors()` / `getWindows(monitors?)` / `hashWindow(window)`** – Query connected macOS displays and open windows directly, or compute stable window hashes.
- **`mergeCapturedLayout(existing, captured)`** – Pure helper that merges a live capture into an existing layout while preserving windows for closed apps.
- **`checkPermission()` / `promptAccessibility()` / `openAccessibilityPreferences()` / `getPermissionInstructions()`** – Inspect and prompt for macOS Accessibility access.
- **Schemas & Types** – `AnchorConfig`, `AnchorConfigSchema`, `AnchorMonitor`, `AnchorMonitorSchema`, `AnchorWindow`, `AnchorWindowSchema`, `AnchorLocation`, `AnchorLocationSchema`, and `CurrentLayout`.

## Features

- Window state management (app name, title, position, size, monitor association)
- Physical monitor detection and matching across display ID or arrangement changes
- Local JSON layout persistence in `~/.anchor/anchors`
- Optional local macOS Location Services capture on save
- macOS Accessibility permission checks and System Settings helpers

## Window Restoration Behavior

Anchor matches saved windows by exact app name and window title. A different title is treated as an unlisted window, even if part of its title matches a saved window.

`anchor.restore()` captures all current windows and plans the complete layout before moving anything. Unlisted windows move first, to the most common saved position and size for their app (ties break by larger saved window area, then stored order). Listed windows move afterwards. A window already within 1% of its target bounds stays put, whether listed or unlisted (horizontal position/width use 1% of target width; vertical position/height use 1% of target height, minimum 1 px). Apps absent from the anchor are left in place.

Native moves resolve windows using their captured title and bounds, then report actual resulting bounds. Failed placements throw an error. App-constrained sizes are verified at the intended position, recorded as `window.constrained`, and returned by `anchor.restore()` in `adjustedWindows`. Restoration uses saved monitor-relative offsets after display IDs or arrangements change. `anchor.matchesMonitors(monitors)` compares physical displays using stable UUIDs, with a model/resolution/scale fallback for legacy anchors.

Structured restore events (restore ID, event order, captured layouts, classification, targets, native results, and failures) are written to `~/.anchor/logs/restore.jsonl` with automatic log rotation. Set `ANCHOR_DISABLE_RESTORE_LOG=1` to disable writing restore logs to disk.

## Saving an Individual Window

`anchor.saveWindow(currentWindow, currentMonitor, savedWindow?)` updates the selected saved window or appends a new one when no saved window is supplied. It updates the referenced monitor and last-saved timestamp, preserves unrelated windows and monitors, and keeps the anchor's existing location. Stale or mismatched saved-window selections are rejected.

## Saving an Existing Anchor

`anchor.applyCapturedLayout(monitors, windows)` merges a live capture into an existing anchor (using `mergeCapturedLayout` under the hood). Call it when updating a saved name, then call `await anchor.save()`. Windows for apps that are open come from the capture, including new titles, while windows for apps that are closed stay saved. Merged monitors include every current display plus any saved display that matches no current display when a preserved window still references it. Calling `save()` refreshes the anchor's optional location.

## Development

```bash
# Run core unit tests from the monorepo root
bun run test --filter=@shipworthy/anchor
```

## License

MIT — see [`LICENSE`](https://github.com/ShipWorthyAI/anchor/blob/main/LICENSE).
