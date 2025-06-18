import { hashMonitorAnchors } from "./monitors.ts";
import type { LayoutAnchor, MonitorAnchor, WindowAnchor } from "./types.ts";

/**
 * Generates an automatic name for a layout state using timestamp and monitor hash.
 * Format: <timestamp>__<monitorHash>
 */
export function generateLayoutName(layout: LayoutAnchor): string {
  const timestamp = layout.timestamp
    .toISOString()
    .replace(/[:.-]/g, "")
    .slice(0, 15); // YYYYMMDDTHHMMSS

  return `${timestamp}__${hashMonitorAnchors(layout.monitors)}`;
}

/**
 * Ensures a window's bounds stay within the monitor's boundaries.
 * Adjusts position and size as needed to keep the window visible.
 */
export function clampBounds(
  window: Pick<WindowAnchor, "x" | "y" | "width" | "height">,
  monitor: MonitorAnchor
): Pick<WindowAnchor, "x" | "y" | "width" | "height"> {
  // Ensure minimum window size
  const minWidth = 100;
  const minHeight = 50;

  let { x, y, width, height } = window;

  // Clamp window size to fit within monitor, but not smaller than minimum
  width = Math.max(minWidth, Math.min(width, monitor.width));
  height = Math.max(minHeight, Math.min(height, monitor.height));

  // Ensure window is positioned within monitor bounds
  x = Math.max(monitor.x, Math.min(x, monitor.x + monitor.width - width));
  y = Math.max(monitor.y, Math.min(y, monitor.y + monitor.height - height));

  return { x, y, width, height };
}

/**
 * Parse a CSV line that may contain quoted strings
 */
export function parseCSVLine(line: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const char = line[i];

    if (char === '"' && (i === 0 || line[i - 1] !== "\\")) {
      // Toggle quote state
      inQuotes = !inQuotes;
      // Don't add the quote character to the content
    } else if (char === "," && !inQuotes) {
      // End of field
      parts.push(current.trim());
      current = "";
    } else if (char === "\\" && i + 1 < line.length && line[i + 1] === '"') {
      // Skip escape character, add the quote
      current += '"';
      i++; // Skip the next character
    } else {
      // Add all other characters
      current += char;
    }

    i++;
  }

  // Don't forget the last field
  if (current.length > 0 || inQuotes) {
    parts.push(current.trim());
  }

  return parts;
}
