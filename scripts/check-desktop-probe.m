// scripts/check-desktop.sh loads this into a copy of Anchor.app, because a script needs the
// Accessibility permission to see or click a menu bar icon. Twice a second it writes what's on screen
// to $PROBE/seen and picks the menu item that $PROBE/pick names.
#import <AppKit/AppKit.h>
#import <objc/runtime.h>

static NSStatusItem *item;
static NSStatusItem *(*make_item)(id, SEL, CGFloat);

static void describe_menu(NSMenu *menu, NSMutableString *out) {
  for (NSMenuItem *each in menu.itemArray) {
    if (!each.isSeparatorItem) [out appendFormat:@"menu: %@\n", each.title];
    describe_menu(each.submenu, out);
  }
}

static NSMenuItem *find_item(NSMenu *menu, NSString *title) {
  for (NSMenuItem *each in menu.itemArray) {
    if (each.enabled && [each.title isEqualToString:title]) return each;
    NSMenuItem *found = find_item(each.submenu, title);
    if (found) return found;
  }
  return nil;
}

static NSString *on_screen(void) {
  NSMutableString *out = [NSMutableString string];
  if (item.isVisible && item.button.image) [out appendString:@"icon\n"];
  if (NSApp.activationPolicy == NSApplicationActivationPolicyRegular) [out appendString:@"dock\n"];
  for (NSWindow *window in NSApp.windows) {
    if ((window.styleMask & NSWindowStyleMaskTitled) && window.isVisible) [out appendFormat:@"window: %@\n", window.title];
  }
  describe_menu(item.menu, out);
  return out;
}

static NSStatusItem *make_and_watch(NSStatusBar *bar, SEL name, CGFloat length) {
  item = make_item(bar, name, length);
  NSString *folder = NSProcessInfo.processInfo.environment[@"PROBE"];
  NSString *seen = [folder stringByAppendingPathComponent:@"seen"];
  NSString *pick = [folder stringByAppendingPathComponent:@"pick"];
  [NSTimer scheduledTimerWithTimeInterval:0.5
                                  repeats:YES
                                    block:^(NSTimer *timer) {
                                      [on_screen() writeToFile:seen atomically:YES encoding:NSUTF8StringEncoding error:nil];
                                      NSString *title = [NSString stringWithContentsOfFile:pick encoding:NSUTF8StringEncoding error:nil];
                                      NSMenuItem *wanted = title ? find_item(item.menu, title) : nil;
                                      if (!wanted) return;
                                      [NSFileManager.defaultManager removeItemAtPath:pick error:nil];
                                      [NSApp sendAction:wanted.action to:wanted.target from:wanted];
                                    }];
  return item;
}

__attribute__((constructor)) static void start(void) {
  // The programs the app runs mustn't load this. With System Integrity Protection off, as on GitHub's
  // runners, Apple's own would try, and stop because this isn't built for arm64e.
  unsetenv("DYLD_INSERT_LIBRARIES");
  Method method = class_getInstanceMethod(NSStatusBar.class, @selector(statusItemWithLength:));
  make_item = (typeof(make_item))method_setImplementation(method, (IMP)make_and_watch);
}
