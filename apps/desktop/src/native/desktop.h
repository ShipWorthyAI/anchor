// The parts of a menu bar app that `ui` doesn't have. `anchor.desktop.native` calls these on the main
// thread, except where they say otherwise. Text is UTF-8 with a length and no terminator.
#pragma once

#include <stddef.h>
#include <stdint.h>

// Sets up the app, the menu bar icon and the display watch. Call it before opening a window.
void anchor_desktop_start(void);
// The descriptor to watch for events, or -1. Each event is a line of JSON; `anchor.desktop.native`
// lists them.
int32_t anchor_desktop_fd(void);
// Reads events. Returns -1 if there are none.
int64_t anchor_desktop_read(uint8_t *buf, size_t len);
// Adds the event `answer`, so that the app looks for finished work. Any thread may call it.
void anchor_desktop_wake(void);
// Replaces the menu with `items`, the JSON of a `Vec<anchor.desktop.tray.Item>`.
void anchor_desktop_set_menu(const uint8_t *items, size_t len);
// Centers the window on the display with the pointer and brings it forward if it's open.
void anchor_desktop_show(void);
// Hides the app, which gives the focus back to the one used before.
void anchor_desktop_hide(void);
// Whether the system uses dark mode.
int32_t anchor_desktop_dark(void);
// Ends the app. Doesn't return.
void anchor_desktop_quit(void);
