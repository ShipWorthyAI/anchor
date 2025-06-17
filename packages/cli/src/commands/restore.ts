import {
  applyWindowAnchors,
  checkAccessibilityPermission,
  getMonitorAnchors,
  hashMonitorAnchors,
  type LayoutAnchor,
  list,
  load,
} from "@shipworthy/anchor";
import { Command } from "commander";

export const restoreCommand = new Command("restore")
  .description("Restore a saved layout")
  .argument("[name]", "Name of the layout to restore (optional)")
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
            "\n❌ Cannot restore layout without accessibility permissions."
          );
          console.log("   Please grant permissions and try again.");
          process.exit(1);
        }

        let layoutToRestore: LayoutAnchor;

        if (name) {
          // If name is provided, load that specific layout
          console.log(`Loading layout: ${name}`);
          layoutToRestore = await load(name);
        } else {
          // If no name provided, find the most recent layout for current monitor setup
          console.log(
            "Finding most recent layout for current monitor configuration..."
          );

          const monitors = await getMonitorAnchors();
          const currentMonitorHash = hashMonitorAnchors(monitors);

          // Get all layouts for current monitor configuration
          const layouts = await list({ monitorHash: currentMonitorHash });

          if (layouts.length === 0) {
            console.error(
              "❌ No saved layouts found for the current monitor configuration."
            );
            console.log(
              "💡 Tip: Use 'anchor save' to save the current layout first."
            );
            process.exit(1);
          }

          // Layouts are already sorted by timestamp (newest first)
          layoutToRestore = layouts[0];
          console.log(`Using most recent layout: ${layoutToRestore.name}`);
        }

        // Display layout information
        console.log("\n📋 Layout Details:");
        console.log(`   Name: ${layoutToRestore.name}`);
        console.log(`   Date: ${layoutToRestore.timestamp.toLocaleString()}`);
        console.log(`   Windows: ${layoutToRestore.windows.length}`);
        console.log(`   Monitors: ${layoutToRestore.monitors.length}`);

        if (options?.dryRun || options?.verbose) {
          if (options?.dryRun) {
            console.log("\n🍸 Dry run mode - no changes will be applied.");
          }
          console.log("\nWindows to restore:");
          for (const window of layoutToRestore.windows) {
            console.log(`   - ${window.appName}: ${window.title}`);
            console.log(`     Position: (${window.x}, ${window.y})`);
            console.log(`     Size: ${window.width}x${window.height}`);
          }
          return;
        }

        // Apply the window layout
        console.log("\n⚓️ Restoring anchored layout...");
        await applyWindowAnchors(layoutToRestore.windows);

        console.log("✅ Layout restored successfully!");
      } catch (error) {
        console.error(
          `❌ Failed to restore layout: ${error instanceof Error ? error.message : String(error)}`
        );
        process.exit(1);
      }
    }
  );
