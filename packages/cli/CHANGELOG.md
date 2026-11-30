# @shipworthy/anchor-cli

## 0.2.2

### Patch Changes

- Switch the macOS Desktop app bundle identifier to `ai.shipworthy.anchor`, automate Homebrew cask updates for `Anchor.app`, and update installation documentation to recommend `mise`.
- Updated dependencies
  - @shipworthy/anchor@0.2.2

## 0.2.1

### Patch Changes

- Upgrade Bun to 1.4.5, update runtime and Rust/Tauri dependencies, and include the signed Packslip bundle in immutable GitHub Releases.
- Updated dependencies
  - @shipworthy/anchor@0.2.1

## 0.2.0

### Minor Changes

- 6381d78: Running `anchor remove` without an anchor `<name>` now allows you to select from a list of your saved anchors.
- 28e001b: Capture the macOS location when saving an Anchor and display saved coordinates in the CLI. Location is optional when permission is denied or a fix is unavailable, and renaming preserves the saved location. Unnamed saves now have distinct timestamps so matching home and office monitor setups do not overwrite each other. Named CLI saves update the captured windows and monitors.

### Patch Changes

- 3d7e593: Fix external-monitor restoration by converting AppKit screen bounds to Accessibility window coordinates before assigning monitors or clamping window positions. Existing saved layouts keep their monitor configuration and can be restored without being recreated.
- bac70cd: Merge a current capture into an existing named anchor. Open apps take their windows from the capture, closed apps keep their saved windows, and monitors keep connected displays plus unmatched displays still used by preserved windows.
- b1a5584: Upgrade runtime dependencies, including Zod, Commander, Ink, and React.
- Updated dependencies [da91a01]
- Updated dependencies [03f4268]
- Updated dependencies [3d7e593]
- Updated dependencies [dc2c76b]
- Updated dependencies [673c39a]
- Updated dependencies [88bfa2f]
- Updated dependencies [f9765b5]
- Updated dependencies [c89fb6a]
- Updated dependencies [bac70cd]
- Updated dependencies [b569e6b]
- Updated dependencies [3af1e67]
- Updated dependencies [28e001b]
- Updated dependencies [b1a5584]
- Updated dependencies [efca1e9]
  - @shipworthy/anchor@0.2.0
