// Unit tests for the applescript module
// Note: runAppleScript integration tests should be run in isolation
// due to module mocking in other test files
import { describe, expect, it } from "bun:test";

import { escapeAppleScriptString, runAppleScript } from "../applescript.ts";

describe("applescript", () => {
  describe("runAppleScript", () => {
    it("should be a function", () => {
      expect(typeof runAppleScript).toBe("function");
    });

    it("should return a promise", async () => {
      const result = runAppleScript('return ""');
      expect(result).toBeInstanceOf(Promise);
      await result.catch((error: unknown) => {
        if (!(error instanceof Error) || process.platform === "darwin") {
          throw error;
        }
        expect(error.message).toContain("command not found: osascript");
      });
    });
  });

  describe("escapeAppleScriptString", () => {
    it("should escape backslashes", () => {
      expect(escapeAppleScriptString("path\\to\\file")).toBe(
        "path\\\\to\\\\file"
      );
    });

    it("should escape double quotes", () => {
      expect(escapeAppleScriptString('say "hello"')).toBe('say \\"hello\\"');
    });

    it("should escape both backslashes and quotes", () => {
      expect(escapeAppleScriptString('path\\to\\"file"')).toBe(
        'path\\\\to\\\\\\"file\\"'
      );
    });

    it("should not modify strings without special characters", () => {
      expect(escapeAppleScriptString("hello world")).toBe("hello world");
    });

    it("should handle empty string", () => {
      expect(escapeAppleScriptString("")).toBe("");
    });

    it("should handle string with only backslash", () => {
      expect(escapeAppleScriptString("\\")).toBe("\\\\");
    });

    it("should handle string with only quote", () => {
      expect(escapeAppleScriptString('"')).toBe('\\"');
    });

    it("should handle multiple consecutive special characters", () => {
      expect(escapeAppleScriptString('""\\\\""')).toBe('\\"\\"\\\\\\\\\\"\\"');
    });

    it("should escape newlines, carriage returns, and tabs", () => {
      expect(escapeAppleScriptString("line1\nline2\rline3\tend")).toBe(
        "line1\\nline2\\rline3\\tend"
      );
    });

    it("should strip null bytes", () => {
      expect(escapeAppleScriptString("hello\0world\0")).toBe("helloworld");
    });

    it("should safely escape strings mixing quotes, backslashes, control chars, and null bytes", () => {
      expect(escapeAppleScriptString('App "X"\0\n\r\t\\end')).toBe(
        'App \\"X\\"\\n\\r\\t\\\\end'
      );
    });
  });
});
