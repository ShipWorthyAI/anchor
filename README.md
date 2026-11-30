<p align="center">
  <img src="./apps/desktop/assets/icons/anchor.png" alt="Anchor Icon" width="128" height="128" />
</p>

<h1 align="center">Anchor</h1>

<p align="center">
  <strong>macOS Window Layout Manager</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#usage">Usage</a> •
  <a href="#requirements">Requirements</a> •
  <a href="./CONTRIBUTING.md">Contributing</a>
</p>

---

## Overview

Anchor is a **developer-friendly CLI, SDK, and Desktop App** that lets you save, list, and restore window layouts on macOS. Whether you regularly switch between a laptop screen and a multi-monitor desk setup, or you simply want to script your ideal workspace, Anchor keeps your windows exactly where you want them.

## Packages

| Package | Version | Description |
| --- | --- | --- |
| `@shipworthy/anchor-cli` | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor-cli?style=flat-square&color=blue) | `anchor` CLI |
| `@shipworthy/anchor` | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor?style=flat-square&color=blue) | Core SDK for managing anchors |

## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- 📍 See where an anchor was saved, with local coordinates and a desktop map button
- ⚓️ Restore windows to their saved anchors

In anchor details, each window shows aligned **Anchor** and **Current** monitor, position, and size rows. Use a changed window's **Save** button to update only that window, or add a currently open window that is not saved. Closed windows display **Not open**.

In the desktop app (`Anchor.app`), anchors matching your connected physical monitors appear first with a **Current** badge, even when macOS changes display IDs or their arrangement. The menubar updates when displays change. Use an anchor's **Save** button to merge your current window layout into it: windows for open apps come from the capture, and windows for closed apps stay saved. Select a card to view its saved monitors, apps, and windows, with the anchor card and its actions at the top.

The menubar **Save…** action updates the anchor when exactly one matches your connected monitors. With multiple matches, it opens Anchors settings so you can choose which to save. With no matches, it opens a naming dialog showing the captured monitors, apps, and windows. Archiving an anchor moves its JSON file to Trash, anchor file menus offer **Reveal in Finder**, and completed actions show a toast.

## Installation

### mise (Recommended)

Install the standalone macOS (Apple Silicon) CLI and/or signed Desktop App (`Anchor.app`) with [mise](https://mise.jdx.dev/bootstrap/packages/brew.html#homebrew-formulae-brew) — no Homebrew installation required:

```bash
# CLI
mise bootstrap packages use -g brew:shipworthyai/tap/anchor

# Desktop app (Anchor.app)
mise bootstrap packages use -g brew-cask:shipworthyai/tap/anchor
```

Or declare them in `~/.config/mise/config.toml` and run `mise bootstrap packages apply`:

```toml
[bootstrap.packages]
"brew:shipworthyai/tap/anchor" = "latest"
"brew-cask:shipworthyai/tap/anchor" = { os = "macos" }
```

### Packslip (CLI)

Install the CLI with a signed keyless Sigstore bundle and GitHub build provenance via [Packslip](https://packslip.dev):

```bash
packslip install github.com/ShipWorthyAI/anchor --pin ps1_olamsypkg57ghog7slrrmqou3y
```

### Homebrew

Install via the [ShipWorthyAI Homebrew tap](https://github.com/ShipWorthyAI/homebrew-tap):

```bash
# CLI
brew install --formula shipworthyai/tap/anchor

# Desktop app (Anchor.app)
brew install --cask shipworthyai/tap/anchor
```

### Bun (CLI)

Requires [Bun](https://bun.sh) on macOS:

```bash
bun install -g @shipworthy/anchor-cli
```

### Manual Desktop App Download / Build from Source

Download the latest signed and notarized `.dmg` from the [GitHub Releases](https://github.com/ShipWorthyAI/anchor/releases) page, or build and install `Anchor.app` locally from source:

```bash
mise run install-desktop
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for local build and signing details.

## Usage

```bash
# Check macOS Accessibility permissions
anchor permissions --check

# Save current window anchors (positions & sizes)
anchor save <name>

# List saved anchors matching connected monitors
anchor list

# List a specific saved anchor
anchor list <name>

# Restore a saved anchor
anchor restore <name>

# Remove a saved anchor
anchor remove <name>
```

## Requirements

- macOS 13 or later on Apple Silicon
- Accessibility permissions (see below)

### macOS Accessibility Permission

Anchor requires Accessibility permission to read and move windows through macOS Accessibility APIs and System Events. If you see an error about "assistive access", follow these steps:

1. Open **System Settings** > **Privacy & Security** > **Accessibility**
2. Authenticate if prompted to make changes
3. Add and enable the application that needs access:
   - **Desktop app:** Add `Anchor.app`
   - **CLI:** Add your terminal (Terminal, iTerm2, Ghostty, Warp, etc.)
4. Restart the app or terminal if changes do not take effect immediately

> **Note:** If using the CLI from VS Code's integrated terminal, grant permission to VS Code itself.

## Privacy & Diagnostics

Anchor runs entirely locally on your Mac with no telemetry, analytics, or external servers:

- **Saved anchors (`~/.anchor/anchors`):** Layouts are stored locally as JSON files. Unnamed saves create distinct layouts; saving the same explicit name merges the current capture into that setup (windows for open apps update from the capture, while windows for closed apps stay saved).
- **Optional Location Services:** Each save optionally requests a fresh location from macOS Location Services and stores the coordinates, accuracy in meters, and measurement time locally in `~/.anchor/anchors`. Allow location access when prompted or in **System Settings** > **Privacy & Security** > **Location Services**. A save still succeeds if access is denied or unavailable within about ten seconds, displaying **Location not recorded**. Saving again refreshes the location, while renaming preserves it.
- **Restore diagnostics (`~/.anchor/logs/restore.jsonl`):** Restoration preserves each saved window's offset within its monitor when that monitor moves, skips nonstandard Accessibility entries, keeps windows already within 1% of their target bounds in place, and reports app-constrained sizes as warnings rather than failing the restore. Structured events are logged to `~/.anchor/logs/restore.jsonl` with automatic rotation. Set `ANCHOR_DISABLE_RESTORE_LOG=1` to disable file logging.

```bash
tail -f ~/.anchor/logs/restore.jsonl
```

For full security and privacy details or vulnerability reporting, see [`SECURITY.md`](SECURITY.md).

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for guidelines on setting up the project, running dev servers, testing, linting, and submitting pull requests. Participation is governed by our [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)

---

Made with ❤️ by ⛵️ ShipWorthy.
