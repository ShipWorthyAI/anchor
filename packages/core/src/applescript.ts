import { execa } from "execa";

/**
 * Execute AppleScript code via osascript and return the result
 * @param script - The AppleScript code to execute
 * @returns Promise that resolves to the script's stdout output
 * @throws Error with stderr details if the script fails
 */
export async function runAppleScript(script: string): Promise<string> {
  try {
    const result = await execa("osascript", ["-s", "s", "-e", script]);
    return result.stdout;
  } catch (error) {
    // Re-throw with stderr details for better debugging
    if (error instanceof Error && "stderr" in error) {
      const execaError = error as { stderr?: string; message: string };
      const errorMessage = execaError.stderr || execaError.message;
      throw new Error(`AppleScript execution failed: ${errorMessage}`);
    }
    throw error;
  }
}

/**
 * Escape a string for use in AppleScript
 * @param str The string to escape
 * @returns The escaped string
 */
export function escapeAppleScriptString(str: string): string {
  // Escape backslashes first, then quotes
  return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
