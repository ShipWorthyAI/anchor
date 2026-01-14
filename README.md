# Anchor ⚓️ – macOS Window Layout Manager

<!-- ![anchor banner](https://raw.githubusercontent.com/lottamus/anchor/main/.github/banner.png) -->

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

```bash
# Clone the repository
git clone https://github.com/lottamus/anchor.git
cd anchor

# Install dependencies
bun install

# Build all packages
bun run build
```

## Usage

```bash
# Save current window anchors (positions & sizes)
bun anchor save <name>

# List saved anchors
bun anchor list

# List a specific saved anchor
bun anchor list <name>

# Restore a saved anchor
bun anchor restore <name>

# Remove a saved anchor
bun anchor remove <name>
```

### Scripts

Run all commands **from the repo root**:

| Script | What it does |
|--------|--------------|
| `bun run build`      | Production build |
| `bun lint`       | Lint all packages |
| `bun typecheck`       | Lint all packages |
| `bun test`       | Run unit tests |
| `bun clean`      | Wipe previous builds |


## Troubleshooting

### Requirements

• macOS 13 or later (uses AppleScript in Phase 1).  
• Bun 1.3+.  (Other versions may work but are not CI-tested.)  
• Full disk-access / accessibility permissions if prompted the first time you manipulate windows.

### macOS Permission Required

Anchor requires permission to access window information through System Events. If you see an error about "assistive access", follow these steps:

1. Open **System Preferences** > **Privacy & Security** > **Accessibility**
2. Click the lock icon to make changes
3. Find and add your terminal application (Terminal, iTerm2, or VS Code)
4. Make sure the checkbox next to your terminal is checked
5. You may need to restart your terminal for changes to take effect

Note: If running from VS Code's integrated terminal, you'll need to grant permission to VS Code itself, not just Terminal.

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full guidelines (Coming soon).

1. Fork & clone this repo.
2. `bun install` – install dependencies.
3. Follow the existing coding style (`biome.json`).  Auto-fix with `bun lint.fix`.
4. Add/adjust unit tests in the affected package.
5. Create a PR – CI must be green.

## License

[MIT](LICENSE)

---

Made with ❤️ by ⛵️ ShipWorthy. 