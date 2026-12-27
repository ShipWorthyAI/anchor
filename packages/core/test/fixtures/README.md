# Fixtures

What the TypeScript version of Anchor (0.2.2, commit `59958ea`) answered, so that the Blood version can be checked against it. `test/fixtures_tests.blood` reads the files here, and `packages/cli/test/cli_tests.blood` reads `packages/cli/test/fixtures/runs.json`.

They were made on Linux by running the old code under Bun 1.4.5 over a list of inputs and writing down each input with its answer. The old code is gone, so nothing here can be made again without checking out that commit. If Anchor is meant to behave differently one day, change the expected value by hand and say why in the commit.

| File | What was run | Cases |
| --- | --- | --- |
| `names.json` | trimming, slugs, AppleScript escaping and name checks | 74 |
| `numbers.json` | numbers as JSON, with four decimals, and rounded | 161 |
| `dates.json` | `new Date(…)` over timestamps, valid and not | 117 |
| `sorted.json` | the sort order of names (`localeCompare`) | 1 list |
| `files.json` | anchor files: which ones load, and what is written back | 114 |
| `monitors.json` | display matching, hashes, coordinates and which display a window is on | 81 |
| `window-hashes.json` | the hash that identifies a window | 80 |
| `merges.json` | saving a layout over an anchor | 45 |
| `captures.json` | reading what the window script prints | 56 |
| `scripts.json` | the scripts given to `osascript`, to the letter | 6 |
| `restores.json` | restore plans, their scripts and their log entries | 40 |
| `results.json` | reading what the restore script prints | 45 |
| `selections.json` | finding the open window that was selected | 40 |
| `overview.json` | the lists that the desktop app shows | 1 set |
| `runs.json` (CLI) | the whole command: output, exit code and the files it left | 79 |

`runs.json` came from the old command itself, with stand-ins for `osascript` and `open`, a fixed clock, UTC, US English and no colors.

Three differences are on purpose, and no case covers them:

- Window sizes written as hexadecimal or `Infinity` in the window script's output. The script never prints them.
- The sort order of the dotless `ı` and of invisible and compatibility characters.
- Bounds that the restore script printed without a number. The old log had `null` for them, and the new one leaves them out.
