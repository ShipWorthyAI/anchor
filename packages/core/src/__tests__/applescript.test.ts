import {
  beforeEach,
  describe,
  expect,
  it,
  type MockedFunction,
  vi,
} from "vitest";
import { runAppleScript } from "../applescript.ts";

// Mock execa
vi.mock("execa", () => ({
  execa: vi.fn(),
}));

// Type for mocked execa result
interface MockExecaResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

// Type for mocked execa error
interface MockExecaError extends Error {
  stderr?: string;
  exitCode?: number;
}

import { execa } from "execa";

const mockedExeca = vi.mocked(execa) as MockedFunction<typeof execa>;

describe("applescript", () => {
  describe("runAppleScript", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("should execute AppleScript successfully and return stdout", async () => {
      const mockScript = 'display dialog "Hello, World!"';
      const mockOutput = "button returned:OK";

      const mockResult: MockExecaResult = {
        stdout: mockOutput,
        stderr: "",
        exitCode: 0,
      };

      // biome-ignore lint/suspicious/noExplicitAny: override for testing
      mockedExeca.mockResolvedValueOnce(mockResult as any);

      const result = await runAppleScript(mockScript);

      expect(result).toBe(mockOutput);
      expect(mockedExeca).toHaveBeenCalledWith("osascript", [
        "-s",
        "s",
        "-e",
        mockScript,
      ]);
    });

    it("should execute AppleScript with JSON output", async () => {
      const mockScript = 'return "{\\"key\\": \\"value\\"}"';
      const mockJsonOutput = '{"key": "value"}';

      const mockResult: MockExecaResult = {
        stdout: mockJsonOutput,
        stderr: "",
        exitCode: 0,
      };

      // biome-ignore lint/suspicious/noExplicitAny: override for testing
      mockedExeca.mockResolvedValueOnce(mockResult as any);

      const result = await runAppleScript(mockScript);

      expect(result).toBe(mockJsonOutput);
      expect(mockedExeca).toHaveBeenCalledWith("osascript", [
        "-s",
        "s",
        "-e",
        mockScript,
      ]);
    });

    it("should throw error with stderr details on script failure", async () => {
      const mockScript = "invalid applescript syntax";
      const mockError: MockExecaError = new Error("Command failed");
      mockError.stderr =
        "syntax error: Expected end of line but found unknown token.";
      mockError.exitCode = 1;

      mockedExeca.mockRejectedValueOnce(mockError);

      await expect(runAppleScript(mockScript)).rejects.toThrow(
        "AppleScript execution failed: syntax error: Expected end of line but found unknown token."
      );

      expect(mockedExeca).toHaveBeenCalledWith("osascript", [
        "-s",
        "s",
        "-e",
        mockScript,
      ]);
    });

    it("should throw error with message when stderr is not available", async () => {
      const mockScript = "some script";
      const mockError: MockExecaError = new Error(
        "Command failed with exit code 1"
      );
      // Add stderr property but set it to undefined to simulate missing stderr
      mockError.stderr = undefined;

      mockedExeca.mockRejectedValueOnce(mockError);

      await expect(runAppleScript(mockScript)).rejects.toThrow(
        "AppleScript execution failed: Command failed with exit code 1"
      );
    });

    it("should rethrow non-execa errors as-is", async () => {
      const mockScript = "some script";
      const mockError = new Error("Some other error");

      mockedExeca.mockRejectedValueOnce(mockError);

      await expect(runAppleScript(mockScript)).rejects.toThrow(
        "Some other error"
      );
    });

    it("should handle empty stdout", async () => {
      const mockScript = 'return ""';

      const mockResult: MockExecaResult = {
        stdout: "",
        stderr: "",
        exitCode: 0,
      };

      // biome-ignore lint/suspicious/noExplicitAny: override for testing
      mockedExeca.mockResolvedValueOnce(mockResult as any);

      const result = await runAppleScript(mockScript);

      expect(result).toBe("");
    });
  });
});
