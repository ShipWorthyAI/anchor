---
"@shipworthy/anchor": patch
---

Match configured windows by exact app and title, move unlisted windows to their app's most common saved bounds first, and leave listed windows within a 1% tolerance untouched. Resolve native windows by captured title and bounds, verify movement results, and write structured restore diagnostics to ~/.anchor/logs/restore.jsonl.
