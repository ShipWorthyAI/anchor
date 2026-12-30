# Contributing to Anchor

Thank you for your interest in contributing to Anchor! This guide will help you get started with development.

## Prerequisites

Install [mise](https://mise.jdx.dev/installing-mise.html) on `PATH`. Mise supplies [Blood](https://blood-lang.org) and the project's lint tools, at the versions and checksums in `mise.lock`.

- Building or running the desktop app requires **macOS 27 or later on Apple Silicon** with Xcode Command Line Tools 27 or later.
- Linux with a C compiler can run every check and test, and builds the `anchor` command, which can list and remove anchors there but not read windows.

## Project Structure

Anchor is a Blood workspace:

```text
anchor/
├── apps/
│   └── desktop/          # Anchor.app: the window and the menu bar icon
│       ├── src/app/      # Blood
│       ├── src/native/   # The Objective-C for what Blood's `ui` package doesn't have
│       ├── test/         # The app's tests
│       ├── macos/        # Info.plist and entitlements
│       └── assets/       # Icons
├── packages/
│   ├── cli/              # The `anchor` command
│   └── core/             # Everything both of them do with windows and anchors
├── scripts/              # Bundling, installing and checking the app
├── hk.pkl                # Git hooks and shared checks
├── mise.toml             # Toolchain versions and tasks
├── package.lock          # Blood packages, pinned by hash
└── workspace.blood       # Workspace members and the Blood version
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
mise install
mise run setup
```

This installs the locked toolchain, fetches the Blood packages in `package.lock`, and installs the repository's [hk](https://hk.jdx.dev) pre-commit hook. The hook checks staged files, applies fixes, and stages the results while preserving unstaged changes. It runs `blood check`, ShellCheck, Taplo TOML validation, GitHub Actions linting with JActionlint, Pkl validation and formatting, and file hygiene checks (merge markers, case conflicts, private keys, trailing whitespace, and final newlines).

## Development

### Running the CLI

You can run the CLI directly from the repo root without building it first:

```bash
blood run anchor.cli.main -- save <name>
blood run anchor.cli.main -- list
```

### Running the Desktop App

```bash
mise run dev
```

This builds `Anchor.app` and runs it with its output in the terminal. Quit it from its menu, change the code, and run it again.

To see the app's screens without a Mac or without clicking through them, draw them to `target/previews`:

```bash
mise run preview-desktop
```

On Linux, first set up `wgpu-native` the way Blood's [`ui` README](https://github.com/anomalyco/blood/blob/v0.0.28/pkg/ui/README.md) describes.

## Available Tasks

Run all of them from the repository root:

| Task | Description |
| --- | --- |
| `mise run setup` | Fetch the packages and install the pre-commit hook |
| `mise run dev` | Build `Anchor.app` and run it |
| `mise run build` | Build `Anchor.app`, its DMG and the CLI archive in `target/release` |
| `mise run check` | Run all type, lint, format, and hygiene checks (`hk check --all`) |
| `mise run fix` | Auto-fix linting and formatting issues (`hk fix --all`) |
| `mise run test` | Run all tests (`blood test`) |
| `mise run check-desktop` | Run the built app and command with a temporary home folder |
| `mise run preview-desktop` | Draw the app's screens to `target/previews` |
| `mise run install-desktop` | Build the app and install it in `/Applications` |
| `mise run clean` | Remove the build output |

## Testing

```bash
# Run all tests
mise run test

# Test one package
blood test packages/core

# Run the tests whose names contain a text
blood test apps/desktop -k "dialog"
```

Tests don't need macOS. They replace everything outside Anchor, such as `osascript`, the clock, the disk and the window, with stand-ins: see `packages/core/test/fakes_tests.blood` for the core and the command, and `Bench` in `apps/desktop/test/view_tests.blood` for the app's window. [`packages/core/test/fixtures`](packages/core/test/fixtures/README.md) holds the expected results that came from Anchor's earlier TypeScript version.

`mise run check-desktop` tests what the others can't: that the built app starts on a real Mac, shows its icon, menu and window, and quits. CI runs it for every pull request. It captures and restores windows only if your terminal may control all apps.

### Writing Tests

Put tests in a `*_tests.blood` file in the `test/` folder of the package, not next to the code. `src/` is only for the source:

```blood
/// What this file checks.
namespace anchor.feature_tests

test "a slug has only letters, digits and dashes" {
    assert anchor.text.slugify("Home Office!") == "home-office"
}
```

## Releases

The version is `version` in `packages/core/package.blood`, and `VERSION` in `packages/core/src/anchor.blood` has to be the same. When a change on `main` raises it to a version that has no tag or release yet, the release workflow builds the CLI archive and the signed app, publishes a GitHub Release, and updates the Homebrew tap. Other changes on `main` release nothing.

What's new goes into `.github/release-notes.md`, in words for people who use Anchor. The change that raises the version replaces what the last release said, and a test checks that the heading has the new version. The release shows it above the list of pull requests that GitHub generates.

## Pull Request Process

1. **Fork & Clone** – Fork the repository and clone your fork locally.

2. **Create a Branch** – Create a feature branch from `main`:

   ```bash
   git checkout -b feat/my-feature
   ```

3. **Make Changes** – Write your code and add or update tests as appropriate.

4. **Check** – Ensure all checks pass:

   ```bash
   mise run check
   ```

5. **Test** – Ensure all tests pass:

   ```bash
   mise run test
   ```

6. **Build** – On a Mac, make sure the app and the command build and run:

   ```bash
   mise run build
   mise run check-desktop
   ```

7. **Commit** – Write clear, descriptive commit messages. Keep Git history linear (rebase rather than merge commits).

8. **Push & PR** – Push your branch and open a pull request. CI must pass before merging.

## macOS Permissions

Anchor needs permission to control other apps to inspect and move their windows. Before macOS 27.3, System Settings called it **Device Control and Data Access**.

### CLI / Terminal

1. Open **System Settings** > **Privacy & Security** > **System & App Protection Override**
2. Add your terminal application (Terminal, iTerm2, Ghostty, VS Code, etc.)
3. Allow it to control all apps, not only some
4. Restart your terminal if needed

If running from VS Code's integrated terminal, grant permission to VS Code itself.

### Desktop App & Code Signing

Local development and local release builds work out of the box without a signing certificate (ad-hoc signed). Build from the repo root with:

```bash
mise run build-desktop-app
```

This compiles the app and packages it as `target/release/bundle/macos/Anchor.app`. `mise run build-desktop` makes the DMG too.

If you have an Apple signing certificate in your login Keychain (`security find-identity -v -p codesigning`) and want macOS to preserve your existing permission across rebuilds, set `APPLE_SIGNING_IDENTITY` before building:

```bash
APPLE_SIGNING_IDENTITY="Developer ID Application: Your Name (TEAMID)" mise run build-desktop-app
```

Keep the signing identity and `ai.shipworthy.anchor` bundle identifier stable across builds so macOS recognizes the existing permission. Changing signing identities (including switching between ad-hoc and certificate-signed builds) requires granting it again once:

1. Quit Anchor and replace `/Applications/Anchor.app` with the new build
2. Remove the old **Anchor.app** entry from **System Settings** > **Privacy & Security** > **System & App Protection Override**
3. Add `/Applications/Anchor.app` again and allow it to control all apps
4. Reopen Anchor and save a layout

The old entry can remain visibly enabled while macOS rejects a changed signature; quitting alone does not update it. Certificate signing does not grant the permission automatically, and Apple notarization is handled separately in release automation.

`mise run dev` runs the app from `target`, which may need its own permission.

## Local Desktop Install

For local build-and-install updates, quit Anchor and run from the repo root:

```bash
mise run install-desktop
```

This builds the desktop app and installs it into `/Applications/Anchor.app`, then removes the checkout's `target` directory. Use `ANCHOR_INSTALL_DIR="$HOME/Applications" mise run install-desktop` to install into your user Applications folder instead (the destination directory must already exist).

The installer refuses to replace a running Anchor instance, stages and verifies the bundle before replacing it, and restores the previous app if final verification fails. Build or installation failures keep the build output for troubleshooting. Avoid running development builds or checks concurrently with installation.

Blood keeps its packages and build cache outside the checkout, in `~/.cache/blood`. All your Blood projects share that folder, so `mise run clean` leaves it alone.

## Troubleshooting

### "Permission denied" or "assistive access" errors

See [macOS Permissions](#macos-permissions) above.

### Build failures in the desktop app

Make sure Xcode Command Line Tools 27 or later are selected (`xcrun clang --version`), then run `mise run clean` and build again.

### Blood version mismatch

`workspace.blood` and `mise.toml` name the same version of Blood. Install it with `mise install`.

## Questions?

If you have questions or need help, feel free to open an issue on [GitHub](https://github.com/ShipWorthyAI/anchor/issues).

---

Made with ❤️ by ⛵️ ShipWorthy
