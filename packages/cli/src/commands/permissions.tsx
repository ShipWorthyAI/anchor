import {
  checkPermission,
  getPermissionInstructions,
  openAccessibilityPreferences,
} from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";

import { Spinner, StatusMessage } from "../components/index.ts";

export type PermissionsState =
  | { status: "checking" }
  | { status: "granted" }
  | { status: "not_granted"; checkOnly: boolean }
  | { status: "opening_preferences" }
  | { status: "preferences_opened" }
  | { status: "preferences_failed" }
  | { status: "error"; message: string };

interface PermissionsCommandProps {
  checkOnly?: boolean;
}

export function getPermissionsExitCode(state: PermissionsState): number {
  if (state.status === "preferences_failed" || state.status === "error") {
    return 1;
  }

  if (state.status === "not_granted" && state.checkOnly) {
    return 1;
  }

  return 0;
}

function PermissionsCommand({ checkOnly }: PermissionsCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<PermissionsState>({ status: "checking" });
  const exitCode = getPermissionsExitCode(state);

  useEffect(() => {
    async function run() {
      try {
        const hasPermission = await checkPermission();

        if (hasPermission) {
          setState({ status: "granted" });
          return;
        }

        if (checkOnly) {
          setState({ checkOnly: true, status: "not_granted" });
          return;
        }

        setState({ checkOnly: false, status: "not_granted" });
      } catch (error) {
        setState({
          message: error instanceof Error ? error.message : String(error),
          status: "error",
        });
      }
    }

    run();
  }, [checkOnly]);

  useEffect(() => {
    async function openPreferences() {
      if (state.status === "opening_preferences") {
        try {
          await openAccessibilityPreferences();
          setState({ status: "preferences_opened" });
        } catch {
          setState({ status: "preferences_failed" });
        }
      }
    }

    openPreferences();
  }, [state.status]);

  // Auto-open preferences after showing instructions
  useEffect(() => {
    if (state.status === "not_granted" && !checkOnly) {
      const timer = setTimeout(() => {
        setState({ status: "opening_preferences" });
      }, 100);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [state.status, checkOnly]);

  // Exit after terminal states are rendered
  useEffect(() => {
    const terminalStates = [
      "granted",
      "not_granted",
      "preferences_opened",
      "preferences_failed",
      "error",
    ];
    if (
      terminalStates.includes(state.status) &&
      (state.status !== "not_granted" || checkOnly)
    ) {
      const timer = setTimeout(() => {
        if (exitCode !== 0) {
          process.exitCode = exitCode;
        }
        exit();
      }, 50);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [state.status, checkOnly, exitCode, exit]);

  switch (state.status) {
    case "checking": {
      return <Spinner message="Checking accessibility permissions..." />;
    }

    case "granted": {
      return (
        <StatusMessage type="success">
          Accessibility permissions are granted!
        </StatusMessage>
      );
    }

    case "not_granted": {
      if (state.checkOnly) {
        return (
          <Box flexDirection="column" gap={1}>
            <StatusMessage type="error">
              Accessibility permissions are NOT granted.
            </StatusMessage>
            <Text dimColor>
              {`Run 'anchor permissions' to grant permissions.`}
            </Text>
          </Box>
        );
      }

      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="warning">
            Accessibility Permissions Required
          </StatusMessage>
          <Box marginLeft={2} flexDirection="column">
            <Text>{getPermissionInstructions()}</Text>
          </Box>
        </Box>
      );
    }

    case "opening_preferences": {
      return <Spinner message="Opening System Settings..." />;
    }

    case "preferences_opened": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="success">System Settings opened.</StatusMessage>
          <Text>Please grant permissions and try again.</Text>
          <Box flexDirection="column" marginTop={1}>
            <Text bold>After granting permissions:</Text>
            <Text dimColor> 1. You may need to restart your terminal</Text>
            <Text dimColor>
              {` 2. Run 'anchor permissions --check' to verify`}
            </Text>
          </Box>
        </Box>
      );
    }

    case "preferences_failed": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            Could not open System Settings automatically.
          </StatusMessage>
          <Text dimColor>
            Please open it manually and navigate to Privacy & Security {">"}{" "}
            Accessibility
          </Text>
        </Box>
      );
    }

    case "error": {
      return (
        <StatusMessage type="error">
          Failed to check permissions: {state.message}
        </StatusMessage>
      );
    }

    default: {
      return null;
    }
  }
}

export function createPermissionsCommand(): Command {
  return new Command("permissions")
    .description("Check and grant accessibility permissions")
    .option("--check", "Check if permissions are granted without prompting")
    .action(async (options: { check?: boolean }) => {
      const { waitUntilExit } = render(
        <PermissionsCommand checkOnly={options.check} />
      );

      await waitUntilExit();
    });
}

export const permissionsCommand = createPermissionsCommand();
