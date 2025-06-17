import {
  checkAccessibilityPermission,
  getPermissionInstructions,
  openAccessibilityPreferences,
} from "@shipworthy/anchor";
import { Command } from "commander";

export const permissionsCommand = new Command("permissions")
  .description("Check and grant accessibility permissions")
  .option("--check", "Check if permissions are granted without prompting")
  .action(async (options: { check?: boolean }) => {
    try {
      const hasPermission = await checkAccessibilityPermission();

      if (hasPermission) {
        console.log("✅ Accessibility permissions are granted!");
        return;
      }

      if (options.check) {
        console.log("❌ Accessibility permissions are NOT granted.");
        console.log("   Run 'anchor permissions' to grant permissions.");
        process.exit(1);
      }

      // Prompt user to grant permissions
      console.log("\n⚠️  Accessibility Permissions Required\n");
      console.log(getPermissionInstructions());

      console.log("\n🔧 Opening System Preferences...");
      try {
        await openAccessibilityPreferences();
        console.log(
          "✅ System Preferences opened. Please grant permissions and try again."
        );
      } catch {
        console.log("❌ Could not open System Preferences automatically.");
        console.log(
          "   Please open it manually and navigate to Privacy & Security > Accessibility"
        );
      }

      console.log("\n📝 After granting permissions:");
      console.log("   1. You may need to restart your terminal");
      console.log("   2. Run 'anchor permissions --check' to verify");
    } catch (error) {
      console.error(
        `❌ Failed to check permissions: ${error instanceof Error ? error.message : String(error)}`
      );
      process.exit(1);
    }
  });
