# Anchor ⚓️ – macOS Window Layout Manager

<!-- ![anchor banner](https://raw.githubusercontent.com/lottamus/anchor/main/.github/banner.png) -->

Anchor is a **developer-friendly CLI, SDK and Desktop App** that lets you save, list and restore window layouts on macOS.  Whether you regularly switch between a laptop screen and a multi-monitor desk setup, or you simply want to script your ideal workspace, Anchor keeps your windows exactly where you want them.

## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- ⚓️ Restore windows to their saved anchors

## Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/anchor.git
cd anchor

# Install dependencies
yarn install

# Build all packages
yarn build
```

## Usage

```bash
# Save current window anchors (positions & sizes)
yarn anchor save <name>

# List saved anchors
yarn anchor list

# Restore a saved anchor
yarn anchor restore <name>

# Remove a saved anchor
yarn anchor remove <name>
```

## Troubleshooting

### macOS Permission Required

Anchor requires permission to access window information through System Events. If you see an error about "assistive access", follow these steps:

1. Open **System Preferences** > **Privacy & Security** > **Accessibility**
2. Click the lock icon to make changes
3. Find and add your terminal application (Terminal, iTerm2, or VS Code)
4. Make sure the checkbox next to your terminal is checked
5. You may need to restart your terminal for changes to take effect

Note: If running from VS Code's integrated terminal, you'll need to grant permission to VS Code itself, not just Terminal.

## Project Structure

```
anchor/
├─ apps/
│  ├─ desktop/           # Desktop app
├─ packages/
│  ├─ cli/           # CLI
│  ├─ core/          # TypeScript SDK
└─ ...
```

### Packages

| Package | Version | Description |
|---------|---------|-------------|
| `@shipworthy/anchor-cli`        | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor-cli) | Exposes the `anchor` command. Depends on `@shipworthy/anchor`. |
| `@shipworthy/anchor`       | ![NPM Version](https://img.shields.io/npm/v/@shipworthy/anchor) | SDK providing window/monitor/state services. Pure TS. |

## Scripts

Run all commands **from the repo root** (Yarn Workspaces / Turborepo will fan-out):

| Script | What it does |
|--------|--------------|
| `yarn dev`        | Watch-mode build of all packages |
| `yarn build`      | Production build (via **tsup**) |
| `yarn lint`       | Lint all packages with **Biome** |
| `yarn test`       | Run unit tests with **Vitest** |
| `yarn clean`      | Wipe previous builds |

## Requirements

• macOS 13 or later (uses AppleScript in Phase 1).  
• Node.js 22+.  (Other versions may work but are not CI-tested.)  
• Full disk-access / accessibility permissions if prompted the first time you manipulate windows.

## Contributing

1. Fork & clone this repo.
2. `yarn install` – install dependencies.
3. Follow the existing coding style (`biome.json`).  Auto-fix with `yarn lint.fix`.
4. Add/adjust unit tests in the affected package.
5. Create a PR – CI must be green.

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full guidelines (Coming soon).

## License

[MIT](LICENSE)

---

Made with ❤️ by ⛵️ ShipWorthy. 