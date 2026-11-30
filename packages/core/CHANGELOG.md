# @shipworthy/anchor

## 0.2.2

### Patch Changes

- Switch the macOS Desktop app bundle identifier to `ai.shipworthy.anchor`, automate Homebrew cask updates for `Anchor.app`, and update installation documentation to recommend `mise`.

## 0.2.1

### Patch Changes

- Upgrade Bun to 1.4.5, update runtime and Rust/Tauri dependencies, and include the signed Packslip bundle in immutable GitHub Releases.

## 0.2.0

### Minor Changes

- 28e001b: Capture the macOS location when saving an Anchor and display saved coordinates in the CLI. Location is optional when permission is denied or a fix is unavailable, and renaming preserves the saved location. Unnamed saves now have distinct timestamps so matching home and office monitor setups do not overwrite each other. Named CLI saves update the captured windows and monitors.

### Patch Changes

- da91a01: Expose Anchor.getFilePath to locate the saved JSON file, including legacy filenames.
- 03f4268: Capture and restore windows for foreground apps System Events cannot attach to, including Xcode Device Hub.
- 3d7e593: Fix external-monitor restoration by converting AppKit screen bounds to Accessibility window coordinates before assigning monitors or clamping window positions. Existing saved layouts keep their monitor configuration and can be restored without being recreated.
- dc2c76b: Restore unlisted Cursor windows to the most common saved bounds for Cursor. Keep distinct workspace names separate and reserve exact window matches before matching changed titles.
- 673c39a: Prefer the larger saved window layout when an app's most-common layout frequencies tie. This prevents incidental capture order from sending unlisted windows to a smaller secondary layout. Record the tie-break policy in restore diagnostics.
- 88bfa2f: Leave windows that are already within 1% of their target bounds in place, including unlisted windows, and read each app's windows once per restore instead of once per window.
- f9765b5: Use the same title-context matching rules for every app. Exclude app-name labels from contextual matches so unrelated windows use their app's most common saved bounds.
- c89fb6a: Restore an individual window to its saved bounds or remove it from an anchor. Desktop window cards also reveal their anchor file in Finder.
- bac70cd: Merge a current capture into an existing named anchor. Open apps take their windows from the capture, closed apps keep their saved windows, and monitors keep connected displays plus unmatched displays still used by preserved windows.
- b569e6b: Match configured windows by exact app and title, move unlisted windows to their app's most common saved bounds first, and leave listed windows within a 1% tolerance untouched. Resolve native windows by captured title and bounds, verify movement results, and write structured restore diagnostics to ~/.anchor/logs/restore.jsonl.
- 3af1e67: Match physical monitors using stable display UUIDs with a legacy model fallback, preserve monitor-relative window positions when displays move, and handle nonstandard Accessibility windows and app-constrained sizes during restoration.
- b1a5584: Upgrade runtime dependencies, including Zod, Commander, Ink, and React.
- efca1e9: Save an individual window's current configuration and monitor without replacing unrelated windows or location data. Desktop anchor details compare saved and current layouts and support adding unlisted windows.
