#include "ax.h"

#ifdef __APPLE__

#include <ApplicationServices/ApplicationServices.h>
#include <dlfcn.h>
#include <math.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

// The array owns the window elements, so they live as long as this does.
typedef struct {
  AXUIElementRef app;
  CFArrayRef windows;
} open_app;

static void release(CFTypeRef value) {
  if (value) CFRelease(value);
}

/// The caller releases the result, which can be NULL.
static CFTypeRef copy_attribute(AXUIElementRef element, CFStringRef name) {
  CFTypeRef value = NULL;
  return AXUIElementCopyAttributeValue(element, name, &value) == kAXErrorSuccess ? value : NULL;
}

static AXUIElementRef window_at(const open_app *app, int32_t index) {
  if (!app || index < 0 || index >= CFArrayGetCount(app->windows)) return NULL;
  return (AXUIElementRef)CFArrayGetValueAtIndex(app->windows, index);
}

static int copy_flag(AXUIElementRef element, CFStringRef name) {
  CFTypeRef value = copy_attribute(element, name);
  int flag = 0;
  if (value && CFGetTypeID(value) == CFBooleanGetTypeID()) {
    flag = CFBooleanGetValue(value);
  } else if (value && CFGetTypeID(value) == CFNumberGetTypeID()) {
    int32_t number = 0;
    flag = CFNumberGetValue(value, kCFNumberSInt32Type, &number) && number == 1;
  }
  release(value);
  return flag;
}

static int copy_pair(AXUIElementRef element, CFStringRef name, AXValueType type, double *first, double *second) {
  CFTypeRef value = copy_attribute(element, name);
  int ok = 0;
  if (value && CFGetTypeID(value) == AXValueGetTypeID() && AXValueGetType(value) == type) {
    double pair[2] = {0, 0};
    _Static_assert(sizeof(CGPoint) == sizeof pair && sizeof(CGSize) == sizeof pair, "both are two doubles");
    ok = AXValueGetValue(value, type, pair);
    *first = trunc(pair[0]);
    *second = trunc(pair[1]);
  }
  release(value);
  return ok;
}

int32_t anchor_ax_all_apps(void) {
  // Looked up by name, because macOS and its SDK have them only since 27.3.
  const void **target = dlsym(RTLD_DEFAULT, "kAXTrustedCheckOptionTargetBundleIdentifier");
  const void **all = dlsym(RTLD_DEFAULT, "kAXTrustedCheckTargetAllApplications");
  if (!target || !*target || !all || !*all) return 1;
  CFDictionaryRef options =
      CFDictionaryCreate(NULL, target, all, 1, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
  if (!options) return 1;
  int32_t trusted = AXIsProcessTrustedWithOptions(options);
  CFRelease(options);
  return trusted;
}

int32_t anchor_ax_owners(const uint8_t *name, size_t name_len, int32_t *pids, size_t capacity) {
  CFStringRef wanted = CFStringCreateWithBytes(NULL, name, (CFIndex)name_len, kCFStringEncodingUTF8, false);
  if (!wanted) return 0;
  pthread_mutex_lock(&lock);
  int32_t found = 0;
  CFArrayRef list = CGWindowListCopyWindowInfo(kCGWindowListOptionAll, kCGNullWindowID);
  CFIndex count = list ? CFArrayGetCount(list) : 0;
  for (CFIndex i = 0; i < count && (size_t)found < capacity; i++) {
    CFDictionaryRef window = CFArrayGetValueAtIndex(list, i);
    CFTypeRef owner = CFDictionaryGetValue(window, kCGWindowOwnerName);
    CFTypeRef number = CFDictionaryGetValue(window, kCGWindowOwnerPID);
    int32_t pid = 0;
    if (!owner || !CFEqual(owner, wanted) || !number) continue;
    if (!CFNumberGetValue(number, kCFNumberSInt32Type, &pid) || pid <= 0) continue;
    int known = 0;
    for (int32_t j = 0; j < found; j++) known |= pids[j] == pid;
    if (!known) pids[found++] = pid;
  }
  release(list);
  pthread_mutex_unlock(&lock);
  CFRelease(wanted);
  return found;
}

uint64_t anchor_ax_open(int32_t pid, int32_t *count) {
  *count = 0;
  AXUIElementRef element = AXUIElementCreateApplication(pid);
  if (!element) return 0;
  pthread_mutex_lock(&lock);
  CFTypeRef windows = copy_attribute(element, kAXWindowsAttribute);
  pthread_mutex_unlock(&lock);
  open_app *app = windows && CFGetTypeID(windows) == CFArrayGetTypeID() ? malloc(sizeof *app) : NULL;
  if (!app) {
    release(windows);
    CFRelease(element);
    return 0;
  }
  app->app = element;
  app->windows = windows;
  *count = (int32_t)CFArrayGetCount(windows);
  return (uint64_t)(uintptr_t)app;
}

int32_t anchor_ax_read(uint64_t handle, int32_t index, anchor_ax_window *window, uint8_t *title, size_t capacity) {
  memset(window, 0, sizeof *window);
  AXUIElementRef element = window_at((const open_app *)(uintptr_t)handle, index);
  if (!element) return -1;
  pthread_mutex_lock(&lock);
  window->has_bounds = copy_pair(element, kAXPositionAttribute, kAXValueCGPointType, &window->x, &window->y)
      && copy_pair(element, kAXSizeAttribute, kAXValueCGSizeType, &window->width, &window->height);
  window->minimized = copy_flag(element, kAXMinimizedAttribute);
  window->fullscreen = copy_flag(element, CFSTR("AXFullScreen"));
  CFTypeRef subrole = copy_attribute(element, kAXSubroleAttribute);
  window->internal = subrole && CFEqual(subrole, kAXUnknownSubrole);
  release(subrole);

  CFTypeRef text = copy_attribute(element, kAXTitleAttribute);
  CFIndex length = 0;
  if (text && CFGetTypeID(text) == CFStringGetTypeID()) {
    CFRange all = CFRangeMake(0, CFStringGetLength(text));
    CFIndex done = CFStringGetBytes(text, all, kCFStringEncodingUTF8, '?', false, title, (CFIndex)capacity, &length);
    if (done < all.length) length = 0;
  }
  release(text);
  pthread_mutex_unlock(&lock);
  return (int32_t)length;
}

int32_t anchor_ax_set(uint64_t handle, int32_t index, int32_t what, double first, double second) {
  AXUIElementRef element = window_at((const open_app *)(uintptr_t)handle, index);
  if (!element) return -1;
  int move = what == ANCHOR_AX_POSITION;
  double pair[2] = {first, second};
  AXValueRef value = AXValueCreate(move ? kAXValueCGPointType : kAXValueCGSizeType, pair);
  if (!value) return -1;
  pthread_mutex_lock(&lock);
  AXError error = AXUIElementSetAttributeValue(element, move ? kAXPositionAttribute : kAXSizeAttribute, value);
  pthread_mutex_unlock(&lock);
  CFRelease(value);
  return error;
}

int32_t anchor_ax_can_resize(uint64_t handle, int32_t index) {
  AXUIElementRef element = window_at((const open_app *)(uintptr_t)handle, index);
  Boolean settable = false;
  if (!element) return 0;
  pthread_mutex_lock(&lock);
  AXError error = AXUIElementIsAttributeSettable(element, kAXSizeAttribute, &settable);
  pthread_mutex_unlock(&lock);
  return error == kAXErrorSuccess && settable;
}

void anchor_ax_close(uint64_t handle) {
  open_app *app = (open_app *)(uintptr_t)handle;
  if (!app) return;
  CFRelease(app->windows);
  CFRelease(app->app);
  free(app);
}

#else

// Anchor runs only on macOS. These let its tests and its command line build elsewhere.

int32_t anchor_ax_all_apps(void) { return 1; }

int32_t anchor_ax_owners(const uint8_t *name, size_t name_len, int32_t *pids, size_t capacity) {
  (void)name, (void)name_len, (void)pids, (void)capacity;
  return 0;
}

uint64_t anchor_ax_open(int32_t pid, int32_t *count) {
  (void)pid;
  *count = 0;
  return 0;
}

int32_t anchor_ax_read(uint64_t app, int32_t index, anchor_ax_window *window, uint8_t *title, size_t capacity) {
  (void)app, (void)index, (void)title, (void)capacity;
  *window = (anchor_ax_window){0};
  return -1;
}

int32_t anchor_ax_set(uint64_t app, int32_t index, int32_t what, double first, double second) {
  (void)app, (void)index, (void)what, (void)first, (void)second;
  return -1;
}

int32_t anchor_ax_can_resize(uint64_t app, int32_t index) {
  (void)app, (void)index;
  return 0;
}

void anchor_ax_close(uint64_t app) { (void)app; }

#endif
