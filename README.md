# Anchor ⚓️ – macOS Window Layout Manager

<!-- ![anchor banner](https://raw.githubusercontent.com/shipworthyai/anchor/main/.github/banner.png) -->

Anchor is a **developer-friendly CLI, SDK and Desktop App** that lets you save, list and restore window layouts on macOS.  Whether you regularly switch between a laptop screen and a multi-monitor desk setup, or you simply want to script your ideal workspace, Anchor keeps your windows exactly where you want them.

## Packages

| Package | Version | Description |
|---------|---------|-------------|
| `@shipworthy/anchor-cli`        | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor-cli?style=flat-square&color=blue) | `anchor` CLI |
| `@shipworthy/anchor`       | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor?style=flat-square&color=blue) | SDK for managing anchors |


## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- ⚓️ Restore windows to their saved anchors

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

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full guidelines on setting up the project, running dev servers, testing, linting, and more.

## License

[MIT](LICENSE)

---

Made with ❤️ by ⛵️ ShipWorthy. 