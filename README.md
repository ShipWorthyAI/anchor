# Anchor ⚓️ – macOS Window Layout Manager

<!-- ![anchor banner](https://raw.githubusercontent.com/shipworthyai/anchor/main/.github/banner.png) -->

Anchor is a **developer-friendly CLI, SDK and Desktop App** that lets you save, list and restore window layouts on macOS. Whether you regularly switch between a laptop screen and a multi-monitor desk setup, or you simply want to script your ideal workspace, Anchor keeps your windows exactly where you want them.

## Packages

| Package | Version | Description |
| --- | --- | --- |
| `@shipworthy/anchor-cli` | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor-cli?style=flat-square&color=blue) | `anchor` CLI |
| `@shipworthy/anchor` | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor?style=flat-square&color=blue) | SDK for managing anchors |

## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- 📍 See where an anchor was saved, with saved coordinates and a desktop map button
- ⚓️ Restore windows to their saved anchors

In anchor details, each window shows aligned **Anchor** and **Current** monitor, position, and size rows. Use a changed window's **Save** button to update only that window, or add a currently open window that is not saved. Closed windows display **Not open**.

In the desktop app, anchors matching your connected physical monitors appear first with a **Current** badge, even when macOS changes display IDs or their arrangement. The menubar updates when displays change. Use an anchor's **Save** button to merge your current window layout into it. Windows for apps that are open come from the capture, and windows for apps that are closed stay saved. Select a card to view its saved monitors, apps, and windows, with the anchor card and its actions at the top.

The menubar **Save…** action updates the anchor when exactly one matches your connected monitors. With multiple matches, it opens Anchors settings so you can choose which to save. With no matches, it opens a naming dialog showing the captured monitors, apps, and windows. Deleting an anchor requires confirmation, and completed actions show a toast.

## Installation

### Desktop App (Recommended)

The desktop app includes the CLI and provides a graphical interface for managing your window layouts.

**Homebrew:**

```bash
brew install shipworthyai/tap/anchor-desktop
```

**Manual Download:**

Download the latest `.dmg` from the [GitHub Releases](https://github.com/shipworthyai/anchor/releases) page.

### CLI Only

If you prefer just the command-line interface:

**Homebrew:**

```bash
brew install shipworthyai/tap/anchor-cli
```

**npm / bun / pnpm / yarn:**

```bash
# npm
npm install -g @shipworthy/anchor-cli

# bun
bun install -g @shipworthy/anchor-cli

# pnpm
pnpm add -g @shipworthy/anchor-cli

# yarn
yarn global add @shipworthy/anchor-cli
```

## Usage

```bash
# Save current window anchors (positions & sizes)
anchor save <name>

# List saved anchors
anchor list

# List a specific saved anchor
anchor list <name>

# Restore a saved anchor
anchor restore <name>

# Remove a saved anchor
anchor remove <name>
```

## Requirements

- macOS 13 or later
- Accessibility permissions (see below)

### Saved locations

Each save requests a fresh location from macOS Location Services and stores the coordinates, accuracy in meters, and measurement time in the local Anchor file under `~/.anchor/anchors`. The desktop app displays the coordinates with a **View map** button; the CLI includes them in lists and details. Rename anchors to “Home” or “Office” for a recognizable label.

Allow location access when macOS prompts, or enable it for Anchor (or your terminal when using the CLI) in **System Settings > Privacy & Security > Location Services**. A save still succeeds if access is denied or no recent location is available within about ten seconds; it displays **Location not recorded**. Saving again refreshes the location, while renaming preserves it. Existing anchors continue to work without location data. Unnamed saves create distinct layouts. Saving the same explicit name merges the current capture into that setup: windows for open apps come from the capture, and windows for closed apps stay saved.

### macOS Accessibility Permission

Anchor requires permission to access window information through System Events. If you see an error about "assistive access", follow these steps:

1. Open **System Preferences** > **Privacy & Security** > **Accessibility**
2. Click the lock icon to make changes
3. Add the application that needs access:
   - **Desktop app:** Add `Anchor.app`
   - **CLI:** Add your terminal (Terminal, iTerm2, Warp, etc.)
4. Make sure the checkbox next to the app is checked
5. You may need to restart the app for changes to take effect

> **Note:** If using the CLI from VS Code's integrated terminal, grant permission to VS Code itself.

## Restore diagnostics

Restoration preserves each saved window’s offset within its monitor when that monitor moves. Nonstandard Accessibility entries such as Arc’s internal windows are excluded. Windows already within 1% of their target bounds stay put, including unlisted windows. If an app constrains a window’s size, Anchor verifies its placement and shows a warning rather than failing the entire restore.

Restore logs are written to `~/.anchor/logs/restore.jsonl` and console output. Each restore has an ID and numbered events showing captured windows, exact matches, unlisted fallback targets, skipped windows within the 1% tolerance, actual movement results, and errors.

```bash
tail -f ~/.anchor/logs/restore.jsonl
```

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full guidelines on setting up the project, running dev servers, testing, linting, and more.

## License

[MIT](LICENSE)

---

Made with ❤️ by ⛵️ ShipWorthy.
