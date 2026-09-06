import { $ } from "bun";

import { runAppleScript } from "./applescript.ts";

/**
 * Check if the current process has accessibility permissions
 * @returns Promise resolving to true if permissions are granted, false otherwise
 */
export async function checkPermission(): Promise<boolean> {
  try {
    // Try to run a simple AppleScript that requires accessibility permissions
    const testScript = `
tell application "System Events"
  return exists (processes whose name is "Finder")
end tell
    `.trim();

    await runAppleScript(testScript);
    return true;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (
      errorMessage.includes("assistive access") ||
      errorMessage.includes("not allowed")
    ) {
      return false;
    }
    // If it's a different error, we assume permissions are granted but something else went wrong
    throw error;
  }
}

/**
 * Open System Preferences to the Accessibility pane
 */
export async function openAccessibilityPreferences(): Promise<void> {
  try {
    // Open System Preferences to the Accessibility pane
    await $`open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"`.quiet();
  } catch (error) {
    console.error("Failed to open System Preferences:", error);
    // Fallback to opening just Security & Privacy
    try {
      await $`open "x-apple.systempreferences:com.apple.preference.security"`.quiet();
    } catch {
      // Last resort - just open System Preferences
      await $`open -a "System Preferences"`.quiet();
    }
  }
}

/**
 * Get the name of the current executable/app that needs permissions
 */
export function getExecutableName(): string {
  // In a bundled app, this would return the app name
  // For CLI usage, we return the terminal app name
  const terminalApp = process.env.TERM_PROGRAM || "Terminal";

  // Map common terminal programs to their proper names
  const terminalAppMap: Record<string, string> = {
    Apple_Terminal: "Terminal",
    alacritty: "Alacritty",
    hyper: "Hyper",
    "iTerm.app": "iTerm",
    kitty: "kitty",
    vscode: "Visual Studio Code",
    wezterm: "WezTerm",
  };

  return terminalAppMap[terminalApp] || terminalApp;
}

/**
 * Get instructions for granting accessibility permissions
 */
export function getPermissionInstructions(): string {
  const appName = getExecutableName();

  return `
Anchor needs accessibility permissions to manage window positions.

To grant permissions:
1. Open System Preferences > Privacy & Security > Accessibility
2. Click the lock icon to make changes (if locked)
3. Find "${appName}" in the list
4. Check the checkbox next to "${appName}"
5. You may need to restart ${appName} after granting permissions

Note: If you don't see "${appName}" in the list:
- Click the "+" button
- Navigate to Applications and select ${appName}
- Or navigate to /usr/bin and select the terminal executable

For VS Code integrated terminal users:
- You may need to grant permissions to "Visual Studio Code" or "Code Helper"
`.trim();
}
