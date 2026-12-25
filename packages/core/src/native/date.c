#include "date.h"

#ifdef __APPLE__

#include <CoreFoundation/CoreFoundation.h>

size_t anchor_date_text(double seconds, const uint8_t *fields, size_t fields_len, uint8_t *out, size_t capacity) {
  size_t length = 0;
  CFLocaleRef locale = CFLocaleCopyCurrent();
  CFStringRef skeleton = CFStringCreateWithBytes(NULL, fields, (CFIndex)fields_len, kCFStringEncodingUTF8, false);
  CFStringRef pattern = skeleton ? CFDateFormatterCreateDateFormatFromTemplate(NULL, skeleton, 0, locale) : NULL;
  // The styles don't matter: the pattern replaces them.
  CFDateFormatterRef formatter =
      pattern ? CFDateFormatterCreate(NULL, locale, kCFDateFormatterShortStyle, kCFDateFormatterShortStyle) : NULL;
  if (formatter) {
    CFDateFormatterSetFormat(formatter, pattern);
    CFStringRef text =
        CFDateFormatterCreateStringWithAbsoluteTime(NULL, formatter, seconds - kCFAbsoluteTimeIntervalSince1970);
    if (text) {
      CFIndex used = 0;
      CFRange all = CFRangeMake(0, CFStringGetLength(text));
      CFIndex done = CFStringGetBytes(text, all, kCFStringEncodingUTF8, 0, false, out, (CFIndex)capacity, &used);
      if (done == all.length) length = (size_t)used;
      CFRelease(text);
    }
    CFRelease(formatter);
  }
  if (pattern) CFRelease(pattern);
  if (skeleton) CFRelease(skeleton);
  if (locale) CFRelease(locale);
  return length;
}

#else

// Anchor only runs on macOS. This is here so that its tests run elsewhere.
size_t anchor_date_text(double seconds, const uint8_t *fields, size_t fields_len, uint8_t *out, size_t capacity) {
  (void)seconds, (void)fields, (void)fields_len, (void)out, (void)capacity;
  return 0;
}

#endif
