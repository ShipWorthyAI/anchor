import { getMonitorAnchors, type LayoutAnchor, list } from "@shipworthy/anchor";
import { Command } from "commander";

/**
 * Format a date for display
 */
function formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

/**
 * Render layout states as a table
 */
function renderTable(layouts: LayoutAnchor[]): void {
  if (layouts.length === 0) {
    console.log("😞 No saved anchors found.");
    return;
  }

  console.log("⚓️ Saved Anchors:");
  console.log("");

  // Calculate column widths
  const nameWidth = Math.max(4, ...layouts.map((l) => l.name.length));
  const dateWidth = 19; // "MM/DD/YYYY HH:MM:SS" length
  const windowsWidth = 7; // "Windows" header length
  const monitorsWidth = 7; // "Monitors" header length
  // Print header
  const separator = "-".repeat(
    nameWidth + dateWidth + windowsWidth + monitorsWidth + 9
  );
  console.log(
    `| ${"Name".padEnd(nameWidth)} | ${"Date".padEnd(dateWidth)} | ${"Windows".padEnd(windowsWidth)} | ${"Monitors".padEnd(monitorsWidth)} |`
  );
  console.log(`|${separator.substring(1, separator.length - 1)}|`);

  // Print rows
  for (const layout of layouts) {
    const name = layout.name.padEnd(nameWidth);
    const date = formatDate(layout.timestamp).padEnd(dateWidth);
    const windows = layout.windows.length.toString().padEnd(windowsWidth);
    const monitors = layout.monitors.length.toString().padEnd(monitorsWidth);

    console.log(`| ${name} | ${date} | ${windows} | ${monitors} | `);
  }

  console.log("");
}

export const listCommand = new Command("list")
  .description("List saved window anchors")
  .option("--all", "List all anchors regardless of monitor configuration")
  .action(async (options: { all?: boolean; current?: boolean }) => {
    try {
      let layouts: LayoutAnchor[];

      if (options.all) {
        // List all layouts
        layouts = await list();
      } else {
        // List only layouts for current monitor setup
        const monitors = await getMonitorAnchors();
        layouts = await list({ monitors });
      }

      renderTable(layouts);
    } catch (error) {
      console.error(
        `❌ Failed to list layouts: ${error instanceof Error ? error.message : String(error)}`
      );
      process.exit(1);
    }
  });
