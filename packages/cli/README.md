# `anchor`

Command-line interface for the [Anchor](https://github.com/ShipWorthyAI/anchor) macOS window layout manager.

```text
$ anchor <command> [options]
```

## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- 📍 Record local coordinates (optional) when saving layouts
- ⚓️ Restore windows to their saved anchors

## Requirements

- **macOS 27 or later on Apple Silicon**
- **Permission to control all apps** for your terminal application (**System Settings** > **Privacy & Security** > **System & App Protection Override**).

## Install

### mise (Recommended)

Install the standalone macOS (Apple Silicon) binary with [mise](https://mise.jdx.dev/bootstrap/packages/brew.html#homebrew-formulae-brew) — no Homebrew installation required:

```bash
mise bootstrap packages use -g brew:shipworthyai/tap/anchor
```

### Packslip

With [mise](https://mise.jdx.dev/dev-tools/backends/packslip.html), which verifies the release's signature and the download:

```bash
mise use -g packslip:ShipWorthyAI/anchor
```

Or with the [`packslip`](https://packslip.dev) command:

```bash
packslip install github.com/ShipWorthyAI/anchor --pin ps1_olamsypkg57ghog7slrrmqou3y
```

### Homebrew

```bash
brew install --formula shipworthyai/tap/anchor
```

Verify the installation:

```bash
anchor --help
```

## Commands

| Command | Description |
| --- | --- |
| `anchor save [name] [--dry-run] [--verbose]` | Save window anchors for connected monitors. `--dry-run` previews without saving; `--verbose` prints detailed layout output. |
| `anchor list [name] [--all]` | List saved anchors matching connected monitors, or inspect a named anchor. `--all` lists all anchors regardless of monitors. |
| `anchor restore [name] [--dry-run] [--verbose]` | Restore windows to a saved anchor (or pick one by number). `--dry-run` previews without moving windows; `--verbose` shows detailed output. |
| `anchor remove [name] [-f, --force]` | Remove a saved anchor from disk. `-f` / `--force` skips the confirmation prompt. |
| `anchor permissions [--check]` | Check the permission to control other apps and open System Settings if missing. `--check` checks without opening System Settings. |

Run `anchor <command> --help` for full command usage.

### Exit Codes

Commands exit with status `0` on success and a non-zero exit code on errors (such as missing permissions, missing anchors, or failed restore operations), making `anchor` safe to use in shell scripts and automation.

## Examples

Check if permissions are granted (non-interactive):

```bash
anchor permissions --check
```

Save the current layout with an automatic name:

```bash
anchor save
```

Save with a custom name (or preview first with `--dry-run`):

```bash
anchor save my-favorite-layout --dry-run
anchor save my-favorite-layout
```

List layouts that match the current monitor setup:

```bash
anchor list
```

List a specific layout:

```bash
anchor list my-favorite-layout
```

List **all** layouts regardless of monitor configuration:

```bash
anchor list --all
```

Restore an anchor matching your current monitors (prompts if multiple match):

```bash
anchor restore
```

Preview or restore a specific anchor:

```bash
anchor restore my-favorite-layout --dry-run
anchor restore my-favorite-layout
```

Remove an anchor without confirmation:

```bash
anchor remove my-favorite-layout --force
```

## Development

The command reads its arguments, prints text and sets the exit code. Everything else is in [`packages/core`](../core). Run it from the repository root:

```bash
blood run anchor.cli.main -- list --all
blood test packages/cli
```

## Restore Logs

Restore operations write structured JSONL diagnostics to `~/.anchor/logs/restore.jsonl` with automatic log rotation. Set `ANCHOR_DISABLE_RESTORE_LOG=1` to disable writing restore logs to disk.

## Support

If you have questions or find a bug, open an issue on the [GitHub repository](https://github.com/ShipWorthyAI/anchor/issues). For security vulnerabilities, see [`SECURITY.md`](https://github.com/ShipWorthyAI/anchor/blob/main/SECURITY.md).

## License

MIT — see [`LICENSE`](https://github.com/ShipWorthyAI/anchor/blob/main/LICENSE).
