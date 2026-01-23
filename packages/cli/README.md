# @shipworthy/anchor-cli

Command-line interface for the [Anchor](https://github.com/shipworthyai/anchor) project.

```text
$ anchor <command> [options]
```

---

## Features

- 🛟 Save window anchors (positions & sizes) across all connected monitors
- ⛵️ View saved anchors and monitor configurations
- ⚓️ Restore windows to their saved anchors

## Requirements

- macOS 13 or later
- Node.js 22+
- Disk-access / accessibility permissions if prompted the first time you manipulate windows.

## Install

```bash
npm i -g @shipworthy/anchor-cli
```

```bash
anchor --help
```

## Commands

| Command | Description |
|---------|-------------|
| `anchor save [name]`    | Save window anchors for connected monitors |
| `anchor list [name] [--all]`   | List saved anchors for connected monitors. Use `--all` to list all anchors. |
| `anchor restore [name]` | Restore windows to a saved anchor │
| `anchor remove <name>`  | Delete an anchor from disk │
| `anchor permissions [--check]`    | Check macOS accessibility permissions. Use `--check` to check without opening system preferences. |

Run `anchor <command> --help` for per-command flags.

## Examples

Check if permissions are granted:

```bash
anchor permissions
```

Save the current layout with an automatic name:

```bash
anchor save
```

Save with a custom name:

```bash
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

Force listing **all** layouts regardless of monitor configuration:

```bash
anchor list --all
```

Restore last used anchor:

```bash
anchor restore
```

Restore a specific anchor:

```bash
anchor restore my-favorite-layout
```

## Support

If you have any questions or feedback, please open an issue on the [GitHub repository](https://github.com/shipworthyai/anchor/issues).


## License

[MIT](../../LICENSE) 