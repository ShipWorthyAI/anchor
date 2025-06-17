import {
  checkAccessibilityPermission,
  getMonitorAnchors,
  getWindowAnchors,
  hashMonitorAnchors,
  type LayoutAnchor,
  list,
} from "@shipworthy/anchor";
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
    console.log("💾 No saved layouts found.");
    return;
  }

  console.log("⚓️ Saved Layouts:");
  console.log("");

  // Calculate column widths
  const nameWidth = Math.max(4, ...layouts.map((l) => l.name.length));
  const dateWidth = 19; // "MM/DD/YYYY HH:MM:SS" length
  const hashWidth = 8; // Monitor hash is hex string
  const windowsWidth = 7; // "Windows" header length

  // Print header
  const separator = "-".repeat(
    nameWidth + dateWidth + hashWidth + windowsWidth + 9
  );
  console.log(
    `| ${"Name".padEnd(nameWidth)} | ${"Date".padEnd(dateWidth)} | ${"Hash".padEnd(hashWidth)} | ${"Windows".padEnd(windowsWidth)} |`
  );
  console.log(`|${separator.substring(1, separator.length - 1)}|`);

  // Print rows
  for (const layout of layouts) {
    const name = layout.name.padEnd(nameWidth);
    const date = formatDate(layout.timestamp).padEnd(dateWidth);
    const hash = layout.monitorHash.substring(0, 8).padEnd(hashWidth);
    const windows = layout.windows.length.toString().padEnd(windowsWidth);

    console.log(`| ${name} | ${date} | ${hash} | ${windows} |`);
  }

  console.log("");
}

export const listCommand = new Command("list")
  .description("List saved window layouts")
  .option("--all", "List all layouts regardless of monitor configuration")
  .option("--current", "List current window layout")
  .action(async (options: { all?: boolean; current?: boolean }) => {
    try {
      let layouts: LayoutAnchor[];

      if (options.all) {
        // List all layouts
        layouts = await list();
      } else {
        // List only layouts for current monitor setup
        const monitors = await getMonitorAnchors();
        const currentMonitorHash = hashMonitorAnchors(monitors);
        layouts = await list({ monitorHash: currentMonitorHash });
      }

      // If --current flag is used, show current windows
      if (options?.current) {
        // Check for accessibility permissions first
        const hasPermission = await checkAccessibilityPermission();
        if (!hasPermission) {
          console.log(
            "\n❌ Cannot list current windows without accessibility permissions."
          );
          console.log("   Please grant permissions and try again.");
          process.exit(1);
        }

        const windows = await getWindowAnchors();
        console.log("\n📐 Current Window Layout:");
        console.log(`   Windows: ${windows.length}`);
      }

      renderTable(layouts);
    } catch (error) {
      console.error(
        `❌ Failed to list layouts: ${error instanceof Error ? error.message : String(error)}`
      );
      process.exit(1);
    }
  });
