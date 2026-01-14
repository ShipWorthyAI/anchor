import type { MonitorAnchor, WindowAnchor } from "@shipworthy/anchor";
import {
  checkPermission,
  compareWindowAnchors,
  generateLayoutName,
  getMonitorAnchors,
  getWindowAnchors,
  type LayoutAnchor,
  list,
  save,
} from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";
import { AnchorDetails, Spinner, StatusMessage } from "../components/index.ts";

// Check if a layout already exists with the same monitor hash and windows
async function findExistingLayout(
  monitors: MonitorAnchor[],
  windows: WindowAnchor[],
  name?: string
): Promise<LayoutAnchor | undefined> {
  const existingLayouts = await list({
    monitors,
    name,
  });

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
        compareWindowAnchors(window, existingWindow)
      )
    );

    if (allWindowsMatch) {
      return existing;
    }
  }

  return undefined;
}

type SaveState =
  | { status: "checking_permissions" }
  | { status: "no_permission" }
  | { status: "saving"; message: string }
  | { status: "dry_run"; layout: LayoutAnchor }
  | { status: "success"; layout: LayoutAnchor; isUpdate: boolean }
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
      return () => clearTimeout(timer);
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

        setState({ status: "saving", message: "Getting current monitors..." });

        // 1. Get current monitors
        const monitors = await getMonitorAnchors();

        setState({ status: "saving", message: "Getting current windows..." });

        // 2. Get current windows
        const windows = await getWindowAnchors(monitors);

        setState({
          status: "saving",
          message: "Checking for existing layout...",
        });

        // 3. Check if this layout already exists
        const existingLayout = await findExistingLayout(
          monitors,
          windows,
          name
        );

        let layout: LayoutAnchor;
        const isUpdate = !!existingLayout;

        if (existingLayout) {
          // Update existing layout
          layout = {
            ...existingLayout,
            name: name || existingLayout.name,
            timestamp: new Date(),
          };
        } else {
          // Create new layout
          layout = {
            name: name || "",
            timestamp: new Date(),
            monitors,
            windows,
          };

          // If no name provided, generate one
          if (!layout.name) {
            layout.name = generateLayoutName(layout);
          }
        }

        if (dryRun || verbose) {
          setState({ status: "dry_run", layout });
          return;
        }

        setState({ status: "saving", message: "Saving layout..." });

        // 4. Save via stateService
        await save(layout);

        // 5. Success
        setState({ status: "success", layout, isUpdate });
      } catch (error) {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    run();
  }, [name, dryRun, verbose]);

  switch (state.status) {
    case "checking_permissions":
      return <Spinner message="Checking permissions..." />;

    case "no_permission":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            Unable to save layout without accessibility permissions.
          </StatusMessage>
          <Text dimColor>Run 'anchor permissions' to grant permissions.</Text>
        </Box>
      );

    case "saving":
      return <Spinner message={state.message} />;

    case "dry_run":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="info">
            Dry run mode - no changes will be applied.
          </StatusMessage>

          <AnchorDetails anchor={state.layout} />
        </Box>
      );

    case "success":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="success">
            Layout {state.isUpdate ? "updated" : "saved"}!
          </StatusMessage>

          <AnchorDetails anchor={state.layout} />
        </Box>
      );

    case "error":
      return (
        <StatusMessage type="error">
          Failed to save layout: {state.message}
        </StatusMessage>
      );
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
