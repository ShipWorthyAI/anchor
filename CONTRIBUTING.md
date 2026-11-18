# Contributing to Anchor

Thank you for your interest in contributing to Anchor! This guide will help you get started with development.

## Prerequisites

Install [mise](https://mise.jdx.dev/installing-mise.html) on `PATH`. Mise supplies Bun, Node.js, Rust, and the project tools. Live window management and signed app bundles require macOS 13 or later. On macOS, install the Xcode command line tools for native compilation. Debian and Ubuntu can build the desktop crate and run the test and lint suites.

## Project Structure

Anchor is a monorepo managed with Turborepo:

```
anchor/
├── apps/
│   └── desktop/          # Tauri desktop app (React + Rust)
├── packages/
│   ├── cli/              # @shipworthy/anchor-cli - CLI tool
│   └── core/             # @shipworthy/anchor - Core SDK
├── hk.pkl                # Git hooks and shared checks
├── oxlint.config.ts      # Ultracite lint rules and TypeScript checking
├── oxfmt.config.ts       # Ultracite formatting rules
├── turbo.json            # Turborepo config
└── package.json          # Root workspace config
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/shipworthyai/anchor.git
cd anchor
```

### 2. Install Tools and Dependencies

On a workstation with the platform libraries installed, run `mise run setup` from the repository root. For Codex Cloud, select the `cloud` profile in the environment's **Install script** with mise on `PATH`.

```bash
mise -E cloud trust && mise -E cloud bootstrap --yes --only packages,tools,task
```

If the Cloud image needs mise itself, install the tested version with `curl -fsSL https://mise.run | MISE_VERSION=2026.11.8 sh` and include `$HOME/.local/bin` on `PATH` for setup and subsequent tasks.

`mise.cloud.toml` declares the Linux system packages and uses the Codex package helper when available. Both environments use `mise.toml` for the locked tools, frozen Bun install, Cargo dependencies, Tauri sidecar, and Rust build. Run `mise deps` to refresh project dependencies after a checkout or lockfile change. Use `mise deps install --dry-run` to see what would run.

`bun install` installs the repository's [hk](https://hk.jdx.dev) pre-commit hook through mise. When upgrading an existing checkout, run `bunx lefthook@2.2.2 uninstall` once before installing dependencies to remove the old hook.

The hook checks staged files, applies fixes, and stages the results while preserving unstaged changes. It uses hk's built-ins for Oxlint and Oxfmt with the existing Ultracite presets, Cargo formatting and Clippy, TOML validation, GitHub Actions linting with JActionlint and ShellCheck, Pkl validation and formatting, and file hygiene checks (merge markers, case conflicts, private keys, trailing whitespace, and final newlines).

Run `mise run test` for core and desktop unit tests, `mise run check` to check the whole repository, or `mise run fix` to apply fixes. Use `mise exec -- hk check path/to/file` to check specific files and `mise exec -- hk run pre-commit --plan` to preview the hook.

### 3. Build All Packages

```bash
bun run build
```

## Development

### Running the CLI

You can run the CLI directly from the repo root without building:

```bash
# Run any CLI command
bun anchor save <name>
bun anchor list
bun anchor restore <name>
bun anchor remove <name>
```

### Running the Desktop App

The full desktop app runs on macOS. Start it from the repository root.

```bash
mise run dev
```

To serve the frontend on its own, use `mise exec -- bun run --cwd apps/desktop dev.frontend`.

## Available Scripts

Run all commands from the repo root:

| Script             | Description                  |
| ------------------ | ---------------------------- |
| `bun run build`    | Build all packages           |
| `bun lint`         | Lint all packages with Biome |
| `bun lint.fix`     | Auto-fix linting issues      |
| `bun typecheck`    | Run TypeScript type checking |
| `bun test`         | Run all tests                |
| `bun clean`        | Remove all build artifacts   |
| `bun anchor <cmd>` | Run the CLI directly         |

### Package-Specific Scripts

You can also run scripts for individual packages:

```bash
# Build a specific package
bun run build --filter=@shipworthy/anchor
bun run build --filter=@shipworthy/anchor-cli

# Test only the core package
bun test --filter=@shipworthy/anchor

# Type check a specific package
bun typecheck --filter=@shipworthy/anchor-cli
```

## Testing

Tests are written using Bun's built-in test runner:

```bash
# Run all tests
bun test

# Run tests in watch mode (from a specific package)
cd packages/core
bun test --watch

# Run a specific test file
bun test packages/core/src/__tests__/storage.test.ts
```

### Writing Tests

Tests should be placed in `__tests__` directories alongside the source code. Use the `bun:test` module:

```typescript
import { describe, test, expect, beforeEach, afterEach } from "bun:test";

describe("MyFeature", () => {
  test("should do something", () => {
    expect(true).toBe(true);
  });
});
```

## Linting & Formatting

```bash
# Check for issues
bun lint

# Auto-fix issues
bun lint.fix
```

### Code Style

- 2 spaces for indentation
- Double quotes for strings
- Semicolons required
- Trailing commas in ES5-compatible positions
- No unused variables or imports
- No `any` types (use proper typing)

## Type Checking

TypeScript is used throughout the project:

```bash
# Check all packages
bun typecheck

# Check a specific package
cd packages/core
bun run typecheck
```

## Creating a Changeset

We use [Changesets](https://github.com/changesets/changesets) to manage versioning and changelogs:

```bash
# Create a new changeset
bun changeset
```

This will prompt you to:

1. Select which packages have changed
2. Choose a bump type (major/minor/patch)
3. Write a summary of changes

Changesets are required for any changes that affect the published packages.

## Pull Request Process

1. **Fork & Clone** – Fork the repository and clone your fork locally.

2. **Create a Branch** – Create a feature branch from `main`:

   ```bash
   git checkout -b feat/my-feature
   ```

3. **Make Changes** – Write your code following the style guide.

4. **Test** – Ensure all tests pass:

   ```bash
   bun test
   ```

5. **Lint** – Ensure code passes linting:

   ```bash
   bun lint
   ```

6. **Type Check** – Ensure no type errors:

   ```bash
   bun typecheck
   ```

7. **Changeset** – If your changes affect published packages, create a changeset:

   ```bash
   bun changeset
   ```

8. **Commit** – Write clear, descriptive commit messages.

9. **Push & PR** – Push your branch and open a pull request. CI must pass before merging.

## macOS Permissions

Anchor requires accessibility permissions to manage windows.

### CLI / terminal

1. Open **System Settings** > **Privacy & Security** > **Accessibility**
2. Add your terminal application (Terminal, iTerm2, VS Code, etc.)
3. Ensure the checkbox is enabled
4. Restart your terminal if needed

If running from VS Code's integrated terminal, grant permission to VS Code itself.

### Desktop app

Release builds use **Developer ID Application: Christopher Lott (BD4C967293)**. Tauri signs the app and its embedded helper before creating the DMG. Keep this identity and the `com.shipworthy.anchor` bundle identifier stable across builds so macOS can recognize the existing Accessibility grant.

Build from the repo root with `bun run build --filter=anchor-desktop`. This builds the core package, regenerates the frontend and helper, then signs and packages the app. The signing certificate and its private key must be available in the login Keychain (`security find-identity -v -p codesigning`). A missing certificate fails the build; it does not silently fall back to ad-hoc signing. Another developer can explicitly override the identity with `APPLE_SIGNING_IDENTITY`. Changing identities requires granting Accessibility again. `bun dev` still uses a separate development executable and may require its own grant.

When migrating from an old ad-hoc build, refresh the grant once:

1. Quit Anchor and replace `/Applications/anchor.app` with the signed build
2. Remove the old **anchor.app** entry from **System Settings** > **Privacy & Security** > **Accessibility**
3. Add `/Applications/anchor.app` again and enable it
4. Reopen Anchor and save a layout

The old entry can remain visibly enabled while macOS rejects the new signature; quitting alone does not update that entry. Certificate signing does not grant Accessibility automatically. Notarization for public distribution is separate from this local signing setup.

Saving with no Accessibility grant used to write an empty `windows: []` layout. Save now refuses that and opens Accessibility settings instead.

## Rust build cache

Development builds keep incremental compilation enabled for fast rebuilds and use `line-tables-only` debug information to reduce disk usage. Backtraces retain file names and line numbers, but Rust debugger inspection of types and variables requires full debug information. To build with full debug information, run `CARGO_PROFILE_DEV_DEBUG=2 cargo build`. Switching debug settings rebuilds affected crates and can leave additional artifacts in `target`.

For local build-and-install updates, quit Anchor and run from the repo root:

```bash
mise run install-desktop
```

This builds the signed desktop app and installs it into `/Applications/anchor.app`, then automatically removes the checkout's entire `target` directory, including debug and release caches and packaged apps/DMGs. The installed app is independent of that directory. Open Anchor again after installation. Use `ANCHOR_INSTALL_DIR="$HOME/Applications" mise run install-desktop` to install into your user Applications folder instead; the destination directory must already exist.

The installer refuses to replace a running Anchor instance, stages and verifies the signed bundle before replacing it, and restores the previous app if final verification fails. Build or installation failures keep the Rust artifacts for troubleshooting. Avoid running development builds or checks concurrently with installation. Clearing the cache trades disk space for a full Rust recompile on the next build or check.

Ordinary `bun run build` keeps its output so it can still be packaged, copied, or inspected. After manually copying a release build out of `target`, use `mise run clean-release` to remove only release artifacts while keeping the development cache, or `cargo clean` to remove both caches.

Development builds, checks, and dependency or toolchain changes can still accumulate artifacts between installations. The cache has no size limit configured; `cargo clean` reclaims that space whenever needed.

## Troubleshooting

### "Permission denied" or "assistive access" errors

See [macOS Permissions](#macos-permissions) above.

### Build failures in the desktop app

Run `mise run setup` to rebuild the workspace locally. In Codex Cloud, rerun the profile's bootstrap to restore the system packages as well.

```bash
mise -E cloud bootstrap --yes --only packages,tools,task
```

### Bun version mismatch

The required Bun version is configured in `mise.toml`. Install it with:

```bash
mise install bun
```

## Questions?

If you have questions or need help, feel free to open an issue on GitHub.

---

Made with ❤️ by ⛵️ ShipWorthy
