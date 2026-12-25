// Reads and moves windows through macOS's Accessibility API, for apps that System Events can't
// address. All but anchor_ax_owners and anchor_ax_all_apps need the permission.
//
// Any thread may call these. They run one at a time.
#pragma once

#include <stddef.h>
#include <stdint.h>

/// One window as anchor_ax_read sees it. Sizes and places are whole points.
typedef struct {
  double x, y, width, height;
  int32_t has_bounds;
  /// Its subrole is AXUnknown, so it isn't a window on the desktop.
  int32_t internal;
  int32_t minimized;
  int32_t fullscreen;
} anchor_ax_window;

/// 0 if the user allowed this process to control some apps but not all, which macOS 27.3 made
/// possible. Without any permission it can be either.
int32_t anchor_ax_all_apps(void);

/// The process IDs that own window server windows under the app name `name`, up to `capacity`.
int32_t anchor_ax_owners(const uint8_t *name, size_t name_len, int32_t *pids, size_t capacity);

/// The windows of a process, kept until anchor_ax_close. Returns 0 if they can't be read.
uint64_t anchor_ax_open(int32_t pid, int32_t *count);

/// Fills `window` and writes the title, without a terminator. Returns the title's length, or -1 if
/// there's no window `index`. A title that doesn't fit reads as empty.
int32_t anchor_ax_read(uint64_t app, int32_t index, anchor_ax_window *window, uint8_t *title, size_t capacity);

enum { ANCHOR_AX_POSITION = 0, ANCHOR_AX_SIZE = 1 };

/// Sets a window's position or size. Returns the AXError, 0 for success.
int32_t anchor_ax_set(uint64_t app, int32_t index, int32_t what, double first, double second);

/// 1 if the window's size can be set.
int32_t anchor_ax_can_resize(uint64_t app, int32_t index);

void anchor_ax_close(uint64_t app);
