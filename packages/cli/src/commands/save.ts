import {
  checkAccessibilityPermission,
  generateLayoutName,
  getMonitorAnchors,
  getWindowAnchors,
  hashMonitorAnchors,
  type LayoutAnchor,
  list,
  save,
  type WindowAnchor,
} from "@shipworthy/anchor";
import { Command } from "commander";

// Simple ID generation function
function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

// Compare two windows based on their properties (excluding id and title)
function windowsMatch(a: WindowAnchor, b: WindowAnchor): boolean {
  return (
    a.appName === b.appName &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height &&
    a.isMinimized === b.isMinimized &&
    a.isMaximized === b.isMaximized &&
    a.isVisible === b.isVisible &&
    a.monitorId === b.monitorId
  );
}

// Check if a layout already exists with the same monitor hash and windows
async function findExistingLayout(
  monitorHash: string,
  windows: WindowAnchor[],
  name?: string
): Promise<LayoutAnchor | undefined> {
  const existingLayouts = await list({ monitorHash, name });

  for (const existing of existingLayouts) {
    if (name && existing.name === name) {
      return existing;
    }

    // Check if window counts match
    if (existing.windows.length !== windows.length) {
      continue;
    }

    // Check if all windows match (order doesn't matter)
    const allWindowsMatch = windows.every((window) =>
      existing.windows.some((existingWindow) =>
        windowsMatch(window, existingWindow)
      )
    );

    if (allWindowsMatch) {
      return existing;
    }
  }

  return undefined;
}

export const saveCommand = new Command("save")
  .description("Save the current app window positions")
  .argument(
    "[name]",
    "Optional name for the layout (auto-generated if omitted)"
  )
  .option("--dry-run", "Show what would be restored without applying changes")
  .option("--verbose", "Show verbose output")
  .action(
    async (
      name?: string,
      options?: { dryRun?: boolean; verbose?: boolean }
    ) => {
      try {
        // Check for accessibility permissions first
        const hasPermission = await checkAccessibilityPermission();
        if (!hasPermission) {
          console.log(
            "\n❌ Unable to save layout without accessibility permissions."
          );

          console.log("   Run 'anchor permissions' to grant permissions.");
          process.exit(1);
        }

        console.log("⚓️ Anchoring the current layout...");

        // 1. Get current monitors
        const monitors = await getMonitorAnchors();

        // 2. Get current windows
        const windows = await getWindowAnchors();

        // 3. Check if this layout already exists
        const monitorHash = hashMonitorAnchors(monitors);
        const existingLayout = await findExistingLayout(
          monitorHash,
          windows,
          name
        );

        let layout: LayoutAnchor;

        if (existingLayout) {
          // Update existing layout
          console.log(`Found an existing layout: ${existingLayout.name}`);
          layout = {
            ...existingLayout,
            name: name || existingLayout.name, // Use provided name or keep existing
            timestamp: new Date(), // Update timestamp
          };
        } else {
          // Create new layout
          layout = {
            id: generateId(),
            name: name || "", // Will be auto-generated if empty
            timestamp: new Date(),
            monitors,
            windows,
            monitorHash,
          };

          // If no name provided, generate one
          if (!layout.name) {
            layout.name = generateLayoutName(layout);
          }
        }

        if (options?.dryRun || options?.verbose) {
          if (options?.dryRun) {
            console.log("\n🍸 Dry run mode - no changes will be applied.");
          }

          console.log("\nWindows to save:");
          for (const window of layout.windows) {
            console.log(`   - ${window.appName}: ${window.title}`);
            console.log(`     Position: (${window.x}, ${window.y})`);
            console.log(`     Size: ${window.width}x${window.height}`);
          }

          return;
        }

        // 4. Save via stateService
        await save(layout);

        // 5. Print success message
        if (existingLayout) {
          console.log(`✅ Layout saved: ${layout.name}`);
        } else {
          console.log(`✅ Layout saved as: ${layout.name}`);
        }
      } catch (error) {
        console.error(
          `❌ Failed to save layout: ${error instanceof Error ? error.message : String(error)}`
        );
        process.exit(1);
      }
    }
  );
