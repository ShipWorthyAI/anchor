// Dates as the user reads them.
#pragma once

#include <stddef.h>
#include <stdint.h>

/// Writes the time `seconds` after 1970 in the user's locale and time zone, with the fields of the
/// ICU skeleton `fields`, such as "yMd". Returns the length, or 0 if that can't be done here.
size_t anchor_date_text(double seconds, const uint8_t *fields, size_t fields_len, uint8_t *out, size_t capacity);
