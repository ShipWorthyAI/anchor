import { $ } from "bun";

/**
 * Execute AppleScript code via osascript and return the result
 * @param script - The AppleScript code to execute
 * @returns Promise that resolves to the script's stdout output
 * @throws {Error} With stderr details if the script fails
 */
export async function runAppleScript(
  script: string,
  options?: { language?: "JavaScript"; timeoutMs?: number }
): Promise<string> {
  try {
    if (options?.timeoutMs) {
      const subprocess = Bun.spawn(
        [
          "osascript",
          ...(options.language ? ["-l", options.language] : []),
          "-e",
          script,
        ],
        { stdout: "pipe", stderr: "pipe" }
      );
      const timeout = setTimeout(
        () => subprocess.kill("SIGKILL"),
        options.timeoutMs
      );
      try {
        const [stdout, stderr, code] = await Promise.all([
          new Response(subprocess.stdout).text(),
          new Response(subprocess.stderr).text(),
          subprocess.exited,
        ]);
        if (code !== 0) {
          throw new Error(stderr || "AppleScript execution timed out");
        }
        return stdout.trim();
      } finally {
        clearTimeout(timeout);
      }
    }
    const result =
      options?.language === "JavaScript"
        ? await $`osascript -l JavaScript -e ${script}`.quiet()
        : await $`osascript -e ${script}`.quiet();
    return result.text().trim();
  } catch (error) {
    // Re-throw with stderr details for better debugging
    if (error instanceof Error && "stderr" in error) {
      const shellError = error as { stderr?: Buffer | string; message: string };
      let stderrText: string | undefined;
      if (shellError.stderr instanceof Buffer) {
        stderrText = shellError.stderr.toString().trim();
      } else if (typeof shellError.stderr === "string") {
        stderrText = shellError.stderr.trim();
      }
      const errorMessage = stderrText || shellError.message;
      throw new Error(`AppleScript execution failed: ${errorMessage}`, {
        cause: error,
      });
    }
    throw error;
  }
}

/**
 * Escape a string for use in AppleScript
 * @param str - The string to escape
 * @returns The escaped string
 */
export function escapeAppleScriptString(str: string): string {
  // Strip null bytes, escape backslashes first, then quotes and control escapes
  return str
    .replaceAll("\0", "")
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t");
}
