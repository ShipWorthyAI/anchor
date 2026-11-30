# Contributing to Anchor

Thank you for your interest in contributing to Anchor! This guide will help you get started with development.

## Prerequisites

Install [mise](https://mise.jdx.dev/installing-mise.html) on `PATH`. Mise supplies Bun, Node.js, Rust, and the project's lint and formatting tools.

- Live window management and macOS app bundles require **macOS 13 or later on Apple Silicon** with Xcode Command Line Tools installed.
- Debian and Ubuntu can build the desktop crate and run the test and lint suites.

## Project Structure

Anchor is a monorepo managed with Turborepo:

```text
anchor/
├── apps/
│   └── desktop/          # Tauri desktop app (React + Rust)
├── packages/
│   ├── cli/              # @shipworthy/anchor-cli - CLI tool
│   └── core/             # @shipworthy/anchor - Core SDK
├── hk.pkl                # Git hooks and shared checks
├── mise.toml             # Toolchain versions and tasks
├── oxlint.config.ts      # Ultracite lint rules and TypeScript checking
├── oxfmt.config.ts       # Ultracite formatting rules
├── turbo.json            # Turborepo config
└── package.json          # Root workspace config
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/ShipWorthyAI/anchor.git
cd anchor
```

### 2. Install Tools and Dependencies

From the repository root, run:

```bash
mise run setup
```

This installs the locked toolchain from `mise.toml`, runs a frozen Bun install, fetches Cargo dependencies, builds the desktop sidecar, and compiles the Rust workspace. Run `mise deps` to refresh dependencies after a lockfile change, or `mise deps install --dry-run` to preview what would run.

`bun install` also installs the repository's [hk](https://hk.jdx.dev) pre-commit hook through mise. The hook checks staged files, applies fixes, and stages the results while preserving unstaged changes. It runs Oxlint (with type-aware TypeScript checking), Oxfmt, Cargo formatting and Clippy, Taplo TOML validation, GitHub Actions linting with JActionlint and ShellCheck, Pkl validation and formatting, and file hygiene checks (merge markers, case conflicts, private keys, trailing whitespace, and final newlines).

> **Cloud containers (`mise.cloud.toml`):** On Codex Cloud or minimal Debian/Ubuntu images, use `mise -E cloud trust && mise -E cloud bootstrap --yes --only packages,tools,task` to install required Linux system packages alongside the `mise.toml` toolchain.

### 3. Build All Packages

```bash
bun run build
```

## Development

### Running the CLI

You can run the CLI directly from the repo root without building:

```bash
bun run anchor save <name>
bun run anchor list
bun run anchor restore <name>
bun run anchor remove <name>
```

### Running the Desktop App

The full desktop app runs on macOS. Start it from the repository root:

```bash
mise run dev
```

To serve the frontend on its own:

```bash
mise exec -- bun run --cwd apps/desktop dev.frontend
```

## Available Scripts

Run all commands from the repository root:

| Script | Description |
| --- | --- |
| `bun run setup` | Install dependencies and build the desktop workspace (`mise run setup`) |
| `bun run dev` | Start development servers (`turbo run dev`) |
| `bun run build` | Build all packages (`turbo run build`) |
| `bun run check` | Run all lint, format, type, and hygiene checks (`hk check --all`) |
| `bun run fix` | Auto-fix linting and formatting issues (`hk fix --all`) |
| `bun run test` | Run all workspace tests (`turbo run test`) |
| `bun run clean` | Remove all build artifacts (`turbo run clean`) |
| `bun run changeset` | Create a changeset for published packages |
| `bun run anchor <cmd>` | Run the CLI directly from source |

Equivalent mise tasks (`mise run check`, `mise run fix`, `mise run test`, `mise run build`, `mise run dev`, `mise run clean`, `mise run install-desktop`) are also defined in `mise.toml`.

### Package-Specific Scripts

You can also target individual packages with Turborepo filters:

```bash
# Build publishable packages
bun run build --filter="@shipworthy/*"

# Build a specific package
bun run build --filter=@shipworthy/anchor
bun run build --filter=@shipworthy/anchor-cli

# Test only the core package
bun run test --filter=@shipworthy/anchor

# Check specific files with hk
mise exec -- hk check path/to/file
```

## Testing

Tests use Bun's built-in test runner:

```bash
# Run all workspace tests
bun run test

# Run tests in watch mode inside a package
cd packages/core
bun test --watch

# Run a specific test file
bun test packages/core/src/__tests__/anchors.test.ts
```

### Writing Tests

Place unit tests in `__tests__` directories alongside source files using `bun:test`:

```typescript
import { describe, expect, test } from "bun:test";

describe("MyFeature", () => {
  test("should do something", () => {
    expect(true).toBe(true);
  });
});
```

## Linting, Formatting & Type Checking

Anchor uses [hk](https://hk.jdx.dev) with [Oxlint](https://oxc.rs) (type-aware linting and TypeScript type checking via `oxlint-tsgolint`) and [Oxfmt](https://oxc.rs) configured through Ultracite presets:

```bash
# Check the entire repository (lint, format, TypeScript type checking, Cargo, workflows, hygiene)
bun run check

# Auto-fix formatting and lint issues
bun run fix

# Preview what the pre-commit hook will run
mise exec -- hk run pre-commit --plan
```

### Code Style

- 2 spaces for indentation
- Double quotes for strings
- Semicolons required
- Trailing commas where valid
- No unused variables or imports
- Proper TypeScript typing (avoid `any`)

## Creating a Changeset

We use [Changesets](https://github.com/changesets/changesets) to manage versioning and changelogs for `@shipworthy/anchor` and `@shipworthy/anchor-cli`:

```bash
bun run changeset
```

This prompts you to:

1. Select which packages have changed
2. Choose a bump type (`major`, `minor`, or `patch`)
3. Write a summary of the changes

Changesets are required for any change that affects published packages.

## Pull Request Process

1. **Fork & Clone** – Fork the repository and clone your fork locally.

2. **Create a Branch** – Create a feature branch from `main`:

   ```bash
   git checkout -b feat/my-feature
   ```

3. **Make Changes** – Write your code and add or update tests as appropriate.

4. **Check** – Ensure linting, formatting, and type checks pass:

   ```bash
   bun run check
   ```

5. **Test** – Ensure all tests pass:

   ```bash
   bun run test
   ```

6. **Build** – Verify packages and desktop frontend/backend build cleanly:

   ```bash
   bun run build --filter="@shipworthy/*"
   bun run --cwd apps/desktop build.frontend && bun run --cwd apps/desktop build.backend
   ```

7. **Changeset** – If your changes affect published packages, create a changeset:

   ```bash
   bun run changeset
   ```

8. **Commit** – Write clear, descriptive commit messages. Keep Git history linear (rebase rather than merge commits).

9. **Push & PR** – Push your branch and open a pull request. CI must pass before merging.

## macOS Permissions

Anchor requires Accessibility permission to inspect and move windows.

### CLI / Terminal

1. Open **System Settings** > **Privacy & Security** > **Accessibility**
2. Add your terminal application (Terminal, iTerm2, Ghostty, VS Code, etc.)
3. Ensure the checkbox is enabled
4. Restart your terminal if needed

If running from VS Code's integrated terminal, grant permission to VS Code itself.

### Desktop App & Code Signing

Local development and local release builds work out of the box without a signing certificate (ad-hoc signed). Build from the repo root with:

```bash
bun run build --filter=anchor-desktop
```

This builds the core package, regenerates the frontend and sidecar helper, and packages `Anchor.app`.

If you have an Apple signing certificate in your login Keychain (`security find-identity -v -p codesigning`) and want macOS to preserve your existing Accessibility grant across rebuilds, set `APPLE_SIGNING_IDENTITY` before building:

```bash
APPLE_SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)" bun run build --filter=anchor-desktop
```

Keep the signing identity and `com.shipworthy.anchor` bundle identifier stable across builds so macOS recognizes the existing Accessibility grant. Changing signing identities (including switching between ad-hoc and certificate-signed builds) requires refreshing the Accessibility grant once:

1. Quit Anchor and replace `/Applications/Anchor.app` with the new build
2. Remove the old **Anchor.app** entry from **System Settings** > **Privacy & Security** > **Accessibility**
3. Add `/Applications/Anchor.app` again and enable it
4. Reopen Anchor and save a layout

The old entry can remain visibly enabled while macOS rejects a changed signature; quitting alone does not update it. Certificate signing does not grant Accessibility automatically, and Apple notarization is handled separately in release automation.

`bun run dev` runs a separate development executable and may require its own Accessibility grant.

## Rust Build Cache & Local Desktop Install

Development builds keep incremental compilation enabled for fast rebuilds and use `line-tables-only` debug information to reduce disk usage. Backtraces retain file names and line numbers, while full Rust debugger inspection of types and variables requires `CARGO_PROFILE_DEV_DEBUG=2 cargo build`.

For local build-and-install updates, quit Anchor and run from the repo root:

```bash
mise run install-desktop
```

This builds the desktop app and installs it into `/Applications/Anchor.app`, then removes the checkout's `target` directory (debug/release caches and packaged apps/DMGs). Use `ANCHOR_INSTALL_DIR="$HOME/Applications" mise run install-desktop` to install into your user Applications folder instead (the destination directory must already exist).

The installer refuses to replace a running Anchor instance, stages and verifies the bundle before replacing it, and restores the previous app if final verification fails. Build or installation failures keep the Rust artifacts for troubleshooting. Avoid running development builds or checks concurrently with installation.

Ordinary `bun run build` keeps its output so it can be packaged, copied, or inspected. After manually copying a release build out of `target`, use `mise run clean-release` to remove only release artifacts while keeping the development cache, or `cargo clean` to remove both caches.

## Troubleshooting

### "Permission denied" or "assistive access" errors

See [macOS Permissions](#macos-permissions) above.

### Build failures in the desktop app

Run `mise run setup` to rebuild the workspace locally. On minimal Linux/cloud environments, rerun `mise -E cloud bootstrap --yes --only packages,tools,task`.

### Bun version mismatch

The required Bun version is configured in `mise.toml`. Install it with:

```bash
mise install bun
```

## Questions?

If you have questions or need help, feel free to open an issue on [GitHub](https://github.com/ShipWorthyAI/anchor/issues).

---

Made with ❤️ by ⛵️ ShipWorthy
