import {
  Anchor,
  checkPermission,
  getAnchors,
  getMonitors,
  getWindows,
} from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";

import { AnchorDetails, Spinner, StatusMessage } from "../components/index.ts";

type SaveState =
  | { status: "checking_permissions" }
  | { status: "no_permission" }
  | { status: "saving"; message: string }
  | { status: "dry_run"; anchor: Anchor }
  | { status: "success"; anchor: Anchor; isUpdate: boolean }
  | { status: "error"; message: string };

interface SaveCommandProps {
  name?: string;
  dryRun?: boolean;
  verbose?: boolean;
}

function SaveCommand({ name, dryRun, verbose }: SaveCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<SaveState>({
    status: "checking_permissions",
  });

  // Exit after terminal states are rendered
  useEffect(() => {
    const terminalStates = ["no_permission", "dry_run", "success", "error"];
    if (terminalStates.includes(state.status)) {
      const timer = setTimeout(exit, 50);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [state.status, exit]);

  useEffect(() => {
    async function run() {
      try {
        // Check for accessibility permissions first
        const hasPermission = await checkPermission();
        if (!hasPermission) {
          setState({ status: "no_permission" });
          return;
        }

        setState({ message: "Getting current monitors...", status: "saving" });

        // 1. Get current monitors
        const monitors = await getMonitors();

        setState({ message: "Getting current windows...", status: "saving" });

        // 2. Get current windows
        const windows = await getWindows(monitors);

        setState({
          message: "Checking for existing layout...",
          status: "saving",
        });

        // 3. Check if this layout already exists
        const existingAnchors = await getAnchors({
          monitors,
          name,
          windows,
        });
        let [anchor] = existingAnchors;

        const isUpdate = !!anchor;

        if (anchor) {
          // Update existing layout
          anchor.name = name || anchor.name;
          anchor.timestamp = new Date();
        } else {
          // Create new layout
          anchor = new Anchor({
            monitors,
            name,
            timestamp: new Date(),
            windows,
          });
        }

        if (dryRun || verbose) {
          setState({ anchor, status: "dry_run" });
          return;
        }

        setState({ message: "Saving layout...", status: "saving" });

        // 4. Save via stateService
        await anchor.save();

        // 5. Success
        setState({ anchor, isUpdate, status: "success" });
      } catch (error) {
        setState({
          message: error instanceof Error ? error.message : String(error),
          status: "error",
        });
      }
    }

    run();
  }, [name, dryRun, verbose]);

  switch (state.status) {
    case "checking_permissions": {
      return <Spinner message="Checking permissions..." />;
    }

    case "no_permission": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            Unable to save layout without accessibility permissions.
          </StatusMessage>
          <Text dimColor>
            {`Run 'anchor permissions' to grant permissions.`}
          </Text>
        </Box>
      );
    }

    case "saving": {
      return <Spinner message={state.message} />;
    }

    case "dry_run": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="info">
            Dry run mode - no changes will be applied.
          </StatusMessage>

          <AnchorDetails anchor={state.anchor} />
        </Box>
      );
    }

    case "success": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="success">
            Layout {state.isUpdate ? "updated" : "saved"}!
          </StatusMessage>

          <AnchorDetails anchor={state.anchor} />
        </Box>
      );
    }

    case "error": {
      return (
        <StatusMessage type="error">
          Failed to save layout: {state.message}
        </StatusMessage>
      );
    }

    default: {
      return null;
    }
  }
}

export const saveCommand = new Command("save")
  .description("Save the current app window positions")
  .argument(
    "[name]",
    "Optional name for the layout (auto-generated if omitted)"
  )
  .option("--dry-run", "Show what would be saved without applying changes")
  .option("--verbose", "Show verbose output")
  .action(
    async (
      name?: string,
      options?: { dryRun?: boolean; verbose?: boolean }
    ) => {
      const { waitUntilExit } = render(
        <SaveCommand
          name={name}
          dryRun={options?.dryRun}
          verbose={options?.verbose}
        />
      );

      await waitUntilExit();

      // Exit with error if we rendered an error
      // The component will handle setting appropriate state
    }
  );
