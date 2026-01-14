import {
  applyWindowAnchors,
  checkPermission,
  getMonitorAnchors,
  type LayoutAnchor,
  list,
  load,
} from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";
import { AnchorDetails, Spinner, StatusMessage } from "../components/index.ts";
import { SelectInput } from "../components/SelectInput.tsx";

type RestoreState =
  | { status: "checking_permissions" }
  | { status: "no_permission" }
  | { status: "loading"; message: string }
  | { status: "select_layout"; layouts: LayoutAnchor[] }
  | { status: "no_layouts" }
  | { status: "dry_run"; layout: LayoutAnchor }
  | { status: "restoring"; layout: LayoutAnchor }
  | { status: "success"; layoutName: string }
  | { status: "error"; message: string };

interface RestoreCommandProps {
  name?: string;
  dryRun?: boolean;
  verbose?: boolean;
}

function RestoreCommand({ name, dryRun, verbose }: RestoreCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<RestoreState>({
    status: "checking_permissions",
  });

  // Exit after terminal states are rendered (except select_layout which needs user input)
  useEffect(() => {
    const terminalStates = [
      "no_permission",
      "no_layouts",
      "dry_run",
      "success",
      "error",
    ];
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

        if (name) {
          // If name is provided, load that specific layout
          setState({ status: "loading", message: `Loading layout: ${name}` });
          const layout = await load(name);
          await handleLayoutSelected(layout);
        } else {
          // If no name provided, find layouts for current monitor setup
          setState({
            status: "loading",
            message: "Finding layouts for current monitor configuration...",
          });

          const monitors = await getMonitorAnchors();
          const layouts = await list({ monitors });

          if (layouts.length === 0) {
            setState({ status: "no_layouts" });
            return;
          }

          if (layouts.length === 1) {
            // Only one layout, use it directly
            await handleLayoutSelected(layouts[0]!);
          } else {
            // Multiple layouts, let user select
            setState({ status: "select_layout", layouts });
          }
        }
      } catch (error) {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    async function handleLayoutSelected(layout: LayoutAnchor) {
      if (dryRun || verbose) {
        setState({ status: "dry_run", layout });
        return;
      }

      setState({ status: "restoring", layout });

      try {
        await applyWindowAnchors(layout.windows);
        setState({ status: "success", layoutName: layout.name });
      } catch (error) {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    run();
  }, [name, dryRun, verbose]);

  const handleSelect = async (item: { value: LayoutAnchor }) => {
    const layout = item.value;

    if (dryRun || verbose) {
      setState({ status: "dry_run", layout });
      return;
    }

    setState({ status: "restoring", layout });

    try {
      await applyWindowAnchors(layout.windows);
      setState({ status: "success", layoutName: layout.name });
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  switch (state.status) {
    case "checking_permissions":
      return <Spinner message="Checking permissions..." />;

    case "no_permission":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            Cannot restore layout without accessibility permissions.
          </StatusMessage>
          <Text dimColor>Please grant permissions and try again.</Text>
        </Box>
      );

    case "loading":
      return <Spinner message={state.message} />;

    case "select_layout": {
      const items = state.layouts.map((layout) => ({
        label: `${layout.name} (${layout.windows.length} windows, ${layout.timestamp.toLocaleString()})`,
        value: layout,
      }));

      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>Select a layout to restore:</Text>
          <SelectInput items={items} onSelect={handleSelect} />
        </Box>
      );
    }

    case "no_layouts":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            No saved layouts found for the current monitor configuration.
          </StatusMessage>
          <Text dimColor>
            Tip: Use 'anchor save' to save the current layout first.
          </Text>
        </Box>
      );

    case "dry_run":
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="info">
            Dry run mode - no changes will be applied.
          </StatusMessage>

          <AnchorDetails anchor={state.layout} />
        </Box>
      );

    case "restoring":
      return <Spinner message="Restoring layout..." />;

    case "success":
      return (
        <StatusMessage type="success">
          Layout restored: {state.layoutName}
        </StatusMessage>
      );

    case "error":
      return (
        <StatusMessage type="error">
          Failed to restore layout: {state.message}
        </StatusMessage>
      );
  }
}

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
      const { waitUntilExit } = render(
        <RestoreCommand
          name={name}
          dryRun={options?.dryRun}
          verbose={options?.verbose}
        />
      );

      await waitUntilExit();
    }
  );
