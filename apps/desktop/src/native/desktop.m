// The parts of a menu bar app that `ui` doesn't have: the icon and its menu, no Dock icon, display
// changes, dark mode, and the Accessibility prompt. Everything the user or the system does here
// becomes a line in a pipe that the app's event loop watches, so nothing calls into Blood.
#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>

#include <errno.h>
#include <fcntl.h>
#include <stdlib.h>
#include <unistd.h>

#include "desktop.h"

static int event_out = -1;
static int event_in = -1;

// Lines are shorter than PIPE_BUF, so each is written whole or not at all, from any thread. A full
// pipe already holds thousands of events that wake the app; one more wouldn't help.
static void send_line(const void *line, size_t len) {
    ssize_t n;
    do n = write(event_out, line, len);
    while (n < 0 && errno == EINTR);
}

static void send_event(NSDictionary *event) {
    NSMutableData *line = [[NSJSONSerialization dataWithJSONObject:event options:0 error:nil] mutableCopy];
    [line appendBytes:"\n" length:1];
    send_line(line.bytes, line.length);
}

void anchor_desktop_wake(void) {
    static const char line[] = "{\"kind\":\"answer\"}\n";
    send_line(line, sizeof line - 1);
}

@interface AnchorApplication : NSApplication
@end

@implementation AnchorApplication
// `ui` makes its app a regular one when it opens a window, which would flash a Dock icon.
- (BOOL)setActivationPolicy:(NSApplicationActivationPolicy)policy {
    if (policy == NSApplicationActivationPolicyRegular) policy = NSApplicationActivationPolicyAccessory;
    return [super setActivationPolicy:policy];
}

// Command-Q, see `anchor_desktop_show`. Quits at once, like Quit in the menu bar. On logging out and
// `osascript -e 'quit app "Anchor"'`, `ui` ends the loop in `main`, which waits for work under way.
- (void)terminate:(id)sender {
    anchor_desktop_quit();
}
@end

@interface AnchorDesktop : NSObject
@property(strong) NSStatusItem *item;
@end

@implementation AnchorDesktop
- (void)picked:(NSMenuItem *)item {
    send_event(@{@"kind" : @"menu", @"id" : item.representedObject});
}

- (void)observeValueForKeyPath:(NSString *)path ofObject:(id)object change:(NSDictionary *)change context:(void *)context {
    send_event(@{@"kind" : @"theme", @"dark" : @(anchor_desktop_dark() != 0)});
}
@end

static AnchorDesktop *desktop;

static void displays_changed(CGDirectDisplayID display, CGDisplayChangeSummaryFlags flags, void *context) {
    // This comes before each change too; only the end of one is news.
    if (flags & kCGDisplayBeginConfigurationFlag) return;
    send_event(@{@"kind" : @"displays"});
}

// Since macOS 27.3 this shows nothing for a new app. Then the first save opens System Settings instead.
static void prompt_accessibility(void) {
    if (AXIsProcessTrusted()) return;
    NSDictionary *options = @{(__bridge NSString *)kAXTrustedCheckOptionPrompt : @YES};
    AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)options);
}

void anchor_desktop_start(void) {
    @autoreleasepool {
        int fds[2];
        if (pipe(fds) == 0) {
            for (int i = 0; i < 2; i++) {
                fcntl(fds[i], F_SETFD, FD_CLOEXEC);
                fcntl(fds[i], F_SETFL, O_NONBLOCK);
            }
            event_in = fds[0];
            event_out = fds[1];
        }
        // The first call decides the class of `NSApp`, so it has to come before `ui`'s.
        [AnchorApplication sharedApplication];
        prompt_accessibility();
        [NSApp setActivationPolicy:NSApplicationActivationPolicyAccessory];

        desktop = [AnchorDesktop new];
        desktop.item = [NSStatusBar.systemStatusBar statusItemWithLength:NSVariableStatusItemLength];
        NSString *path = [NSBundle.mainBundle pathForResource:@"menubar" ofType:@"png"];
        NSImage *icon = path ? [[NSImage alloc] initWithContentsOfFile:path] : nil;
        icon.template = YES;
        icon.size = NSMakeSize(18, 18);
        desktop.item.button.image = icon;
        if (!icon) desktop.item.button.title = @"Anchor";
        desktop.item.button.toolTip = @"Anchor";

        [NSApp addObserver:desktop forKeyPath:@"effectiveAppearance" options:0 context:NULL];
        CGError error = CGDisplayRegisterReconfigurationCallback(displays_changed, NULL);
        if (error != kCGErrorSuccess) NSLog(@"Unable to observe display changes: %d", error);
    }
}

int32_t anchor_desktop_fd(void) {
    return event_in;
}

int64_t anchor_desktop_read(uint8_t *buf, size_t len) {
    ssize_t n;
    do n = read(event_in, buf, len);
    while (n < 0 && errno == EINTR);
    return n > 0 ? n : -1;
}

static NSMenu *build_menu(NSArray *items) {
    NSMenu *menu = [NSMenu new];
    menu.autoenablesItems = NO;
    for (NSDictionary *each in items) {
        if ([each[@"separator"] boolValue]) {
            [menu addItem:[NSMenuItem separatorItem]];
            continue;
        }
        NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:each[@"title"] action:NULL keyEquivalent:@""];
        item.enabled = [each[@"enabled"] boolValue];
        NSArray *children = each[@"items"];
        NSString *name = each[@"id"];
        if (children.count > 0) {
            item.submenu = build_menu(children);
        } else if (name.length > 0) {
            item.target = desktop;
            item.action = @selector(picked:);
            item.representedObject = name;
        }
        [menu addItem:item];
    }
    return menu;
}

void anchor_desktop_set_menu(const uint8_t *items, size_t len) {
    @autoreleasepool {
        NSData *json = [NSData dataWithBytes:items length:len];
        NSArray *parsed = [NSJSONSerialization JSONObjectWithData:json options:0 error:nil];
        if (parsed) desktop.item.menu = build_menu(parsed);
    }
}

// The window `ui` opened for the app.
static NSWindow *main_window(void) {
    for (NSWindow *window in NSApp.windows) {
        if ((window.styleMask & NSWindowStyleMaskTitled) && [window.title isEqualToString:@"Anchor"]) return window;
    }
    return nil;
}

static NSScreen *screen_with_pointer(void) {
    NSPoint pointer = NSEvent.mouseLocation;
    for (NSScreen *screen in NSScreen.screens) {
        if (NSMouseInRect(pointer, screen.frame, NO)) return screen;
    }
    return NSScreen.screens.firstObject; // The primary display.
}

void anchor_desktop_show(void) {
    @autoreleasepool {
        // Command-Q goes to `ui`, which would wait for work under way. See `terminate:`.
        for (NSMenuItem *top in NSApp.mainMenu.itemArray) {
            for (NSMenuItem *item in top.submenu.itemArray) {
                if (![item.keyEquivalent isEqualToString:@"q"]) continue;
                item.target = NSApp;
                item.action = @selector(terminate:);
            }
        }
        NSWindow *window = main_window();
        NSScreen *screen = screen_with_pointer();
        // There's no Dock icon to bring a minimized window back from.
        window.styleMask &= ~NSWindowStyleMaskMiniaturizable;
        if (screen && !(window.styleMask & NSWindowStyleMaskFullScreen)) {
            NSRect area = screen.visibleFrame;
            NSSize size = window.frame.size;
            [window setFrameOrigin:NSMakePoint(NSMidX(area) - size.width / 2, NSMidY(area) - size.height / 2)];
        }
        [NSApp unhideWithoutActivation];
        // A closed window appears once `ui` has drawn it.
        if (window.visible) {
            [window makeKeyAndOrderFront:nil];
            [NSApp activateIgnoringOtherApps:YES];
        }
    }
}

void anchor_desktop_hide(void) {
    @autoreleasepool {
        [NSApp hide:nil];
    }
}

int32_t anchor_desktop_dark(void) {
    @autoreleasepool {
        NSArray *names = @[ NSAppearanceNameAqua, NSAppearanceNameDarkAqua ];
        NSString *best = [NSApp.effectiveAppearance bestMatchFromAppearancesWithNames:names];
        return [best isEqualToString:NSAppearanceNameDarkAqua];
    }
}

// Work on other threads may be under way. Anchors are written to a new file that then replaces the old
// one, so leaving in the middle of that loses nothing.
void anchor_desktop_quit(void) {
    exit(0);
}
