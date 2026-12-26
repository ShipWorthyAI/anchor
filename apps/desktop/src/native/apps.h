// Finds the apps on this Mac. `anchor.desktop.apps` picks from them.
#pragma once

#include <stddef.h>
#include <stdint.h>

// Writes the apps as JSON to `buf`, running ones first: `[{"path": "/…/Safari.app", "names": ["Safari",
// …]}]`. Every app has the same kinds of names in the same order, and "" for one it doesn't have.
// Returns the length of the JSON, or 0 if that failed. If it's more than `len`, nothing was written.
// Any thread may call it. It reads a file of every app, which takes a moment.
int64_t anchor_desktop_apps(uint8_t *buf, size_t len);
