// Finds the apps on this Mac and what each is called, see `apps.h`. An anchor only has the name that
// System Events gives a process. That's often the name of its executable, not the one on its icon, so
// this collects every name an app has.
#import <AppKit/AppKit.h>

#include "apps.h"

// `called` is what macOS calls the app if it's running.
static void add_app(NSString *path, NSString *called, NSMutableDictionary *found, NSMutableArray *order) {
    if (![path.pathExtension isEqualToString:@"app"] || found[path]) return;
    // Read from the file, because `NSBundle` keeps every bundle in memory.
    NSURL *url = [NSURL fileURLWithPath:path isDirectory:YES];
    NSDictionary *info = CFBridgingRelease(CFBundleCopyInfoDictionaryForURL((__bridge CFURLRef)url));
    NSString *shown = [NSFileManager.defaultManager displayNameAtPath:path];
    // Finder can be set to show the extension.
    if ([shown hasSuffix:@".app"]) shown = shown.stringByDeletingPathExtension;
    NSMutableArray *names = [NSMutableArray array];
    [names addObject:called ?: @""];
    [names addObject:shown ?: @""];
    [names addObject:path.lastPathComponent.stringByDeletingPathExtension];
    for (NSString *key in @[ @"CFBundleDisplayName", @"CFBundleName", @"CFBundleExecutable" ]) {
        id name = info[key];
        [names addObject:[name isKindOfClass:NSString.class] ? name : @""];
    }
    found[path] = @{@"path" : path, @"names" : names};
    [order addObject:path];
}

// Adds the apps in `folder`, in its folders if `deeper`, and inside other apps, where Xcode has some.
static void add_folder(NSString *folder, BOOL deeper, NSMutableDictionary *found, NSMutableArray *order) {
    for (NSString *name in [NSFileManager.defaultManager contentsOfDirectoryAtPath:folder error:nil]) {
        NSString *path = [folder stringByAppendingPathComponent:name];
        if ([name.pathExtension isEqualToString:@"app"]) {
            add_app(path, nil, found, order);
            if (!deeper) continue;
            add_folder([path stringByAppendingPathComponent:@"Contents/Applications"], NO, found, order);
            add_folder([path stringByAppendingPathComponent:@"Contents/Developer/Applications"], NO, found, order);
        } else if (deeper && name.pathExtension.length == 0) {
            add_folder(path, NO, found, order);
        }
    }
}

int64_t anchor_desktop_apps(uint8_t *buf, size_t len) {
    @autoreleasepool {
        NSMutableDictionary *found = [NSMutableDictionary dictionary];
        NSMutableArray *order = [NSMutableArray array];
        for (NSRunningApplication *app in NSWorkspace.sharedWorkspace.runningApplications) {
            if (app.bundleURL) add_app(app.bundleURL.path, app.localizedName, found, order);
        }
        NSArray *folders = @[
            @"/Applications",
            [NSHomeDirectory() stringByAppendingPathComponent:@"Applications"],
            @"/System/Applications",
            // Where Safari really is.
            @"/System/Cryptexes/App/System/Applications",
            // Finder, and in a folder there the likes of Archive Utility.
            @"/System/Library/CoreServices",
        ];
        for (NSString *folder in folders) add_folder(folder, YES, found, order);
        NSArray *apps = [found objectsForKeys:order notFoundMarker:NSNull.null];
        NSData *json = [NSJSONSerialization dataWithJSONObject:apps options:0 error:nil];
        if (json.length <= len) [json getBytes:buf length:len];
        return (int64_t)json.length;
    }
}
