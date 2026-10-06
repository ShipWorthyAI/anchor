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

When restoring a layout, Anchor reserves exact app-and-title matches first. For every app, changed titles can match through a shared trailing context segment, such as a workspace name. Standalone app-name labels are excluded from contextual matching, and distinct context names remain distinct, including hyphenated names.

Every unmatched window uses the most common saved position and size for its app. This applies to additional windows as well as windows whose titles changed. If an app has no saved windows, Anchor leaves its windows in place.
