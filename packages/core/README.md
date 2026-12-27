# Anchor core

The [Blood](https://blood-lang.org) package `anchor`, which the desktop app and the `anchor` command both run on. It finds out which displays and windows there are, saves and restores layouts, and keeps them in `~/.anchor/anchors`.

`version` in [`package.blood`](package.blood) is the version of all of Anchor. A merge into `main` that raises it makes a release.

## Where things are

| Namespace | What it does |
| --- | --- |
| `anchor.anchors` | What the app and the command do with anchors: save, merge, rename, archive, restore |
| `anchor.store` | The anchor files |
| `anchor.capture`, `anchor.windows` | The windows that are open now |
| `anchor.monitors`, `anchor.layout` | Which display is which, and how a new layout goes over a saved one |
| `anchor.restore`, `anchor.log` | Moving windows back, and the restore log |
| `anchor.script` | The AppleScript and JavaScript that `osascript` runs |
| `anchor.ax` | macOS's Accessibility API, for apps that System Events can't address |
| `anchor.permissions`, `anchor.location` | The permission to control other apps and the optional location |

Only `src/native` calls macOS directly. Tests replace that, `osascript`, the clock and the disk with the stand-ins in `test/fakes_tests.blood`, so they run on Linux too.

[`test/fixtures`](test/fixtures/README.md) holds the answers of the TypeScript version that this package replaced.

## Window Restoration Behavior

Anchor matches saved windows by exact app name and window title. A different title is treated as an unlisted window, even if part of its title matches a saved window.

A restore captures all current windows and plans the complete layout before moving anything. Unlisted windows move first, to the most common saved position and size for their app (ties break by larger saved window area, then stored order). Listed windows move afterwards. A window already within 1% of its target bounds stays put, whether listed or unlisted (horizontal position/width use 1% of target width; vertical position/height use 1% of target height, minimum 1 px). Apps absent from the anchor are left in place.

Moves find windows by their captured title and bounds, then report the bounds they ended up with. A failed move fails the restore. Sizes that an app doesn't allow are checked at the intended position, logged as `window.constrained`, and reported as adjusted windows. Restoration uses saved monitor-relative offsets after display IDs or arrangements change. Displays are compared by their stable UUIDs, or by model, resolution and scale if an old anchor has none.

Structured restore events (restore ID, event order, captured layouts, classification, targets, results, and failures) are written to `~/.anchor/logs/restore.jsonl` with automatic log rotation. Set `ANCHOR_DISABLE_RESTORE_LOG=1` to disable writing restore logs to disk.

## Saving an Individual Window

Saving one window updates the selected saved window, or adds a new one if none is selected. It updates the display the window is on and the last-saved time, preserves unrelated windows and monitors, and keeps the anchor's location. If the windows have changed since they were shown, nothing is saved.

## Saving an Existing Anchor

Saving over an anchor merges the current layout into it. Windows for apps that are open come from the capture, including new titles, while windows for apps that are closed stay saved. Merged monitors include every current display plus any saved display that matches no current display when a preserved window still references it. The location is refreshed.

## License

MIT, see [`LICENSE`](https://github.com/ShipWorthyAI/anchor/blob/main/LICENSE).
