# Contributing to Anchor

Thank you for your interest in contributing to Anchor! This guide will help you get started with development.

## Prerequisites

Before you begin, ensure you have the following installed:

| Requirement | Version | Notes |
| --- | --- | --- |
| macOS | 13+ | Required for window management APIs |
| Bun | 1.3+ | Package manager and runtime ([install](https://bun.sh)) |
| Node.js | 24+ | For compatibility with some tooling |
| Rust | 1.77.2+ | Required for the desktop app ([install](https://rustup.rs)) |

## Project Structure

Anchor is a monorepo managed with Turborepo:

```
anchor/
├── apps/
│   └── desktop/          # Tauri desktop app (React + Rust)
├── packages/
│   ├── cli/              # @shipworthy/anchor-cli - CLI tool
│   └── core/             # @shipworthy/anchor - Core SDK
├── biome.json            # Linting & formatting config
├── turbo.json            # Turborepo config
└── package.json          # Root workspace config
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/shipworthyai/anchor.git
cd anchor
```

### 2. Install Dependencies

```bash
bun install
```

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

From the `apps/desktop` directory:

```bash
cd apps/desktop

# Start the development server (frontend only)
bun dev

# To run the full Tauri app in dev mode, use:
cd crates/tauri
cargo tauri dev
```

> **Note:** Running the Tauri app requires Rust and the Tauri CLI. Install with:
>
> ```bash
> cargo install tauri-cli
> ```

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

The desktop app is ad-hoc signed. Each rebuild is a new TCC identity:

1. Replace `/Applications/anchor.app` with the new build
2. Enable **anchor** in **System Settings** > **Privacy & Security** > **Accessibility** (and **anchor-server** if it appears)
3. **Quit and reopen** Anchor — a grant does not apply to the already-running process

Saving with no Accessibility grant used to write an empty `windows: []` layout. Save now refuses that and opens Accessibility settings instead.

## Troubleshooting

### "Permission denied" or "assistive access" errors

See [macOS Permissions](#macos-permissions) above.

### Build failures in the desktop app

Ensure Rust and Tauri CLI are installed:

```bash
# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install Tauri CLI
cargo install tauri-cli
```

### Bun version mismatch

The project requires Bun 1.3+. Update with:

```bash
bun upgrade
```

## Questions?

If you have questions or need help, feel free to open an issue on GitHub.

---

Made with ❤️ by ⛵️ ShipWorthy
