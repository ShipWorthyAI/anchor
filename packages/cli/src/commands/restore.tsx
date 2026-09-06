import {
  checkPermission,
  getAnchor,
  getAnchors,
  getMonitors,
} from "@shipworthy/anchor";
import type { Anchor } from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";

import { AnchorDetails, Spinner, StatusMessage } from "../components/index.ts";
import { SelectInput } from "../components/SelectInput.tsx";

type RestoreState =
  | { status: "checking_permissions" }
  | { status: "no_permission" }
  | { status: "loading"; message: string }
  | { status: "select_anchor"; anchors: Anchor[] }
  | { status: "no_anchors" }
  | { status: "dry_run"; anchor: Anchor }
  | { status: "restoring"; anchorName: string }
  | { status: "success"; anchorName: string }
  | { status: "error"; message: string };

interface RestoreCommandProps {
  name?: string;
  dryRun?: boolean;
  verbose?: boolean;
}

async function handleRestoreAnchor({
  anchor,
  setState,
  dryRun,
  verbose,
}: {
  anchor: Anchor;
  setState: (state: RestoreState) => void;
  dryRun?: boolean;
  verbose?: boolean;
}) {
  if (dryRun || verbose) {
    setState({ anchor, status: "dry_run" });
    return;
  }

  setState({ anchorName: anchor.name, status: "restoring" });

  try {
    await anchor.restore();
    setState({ anchorName: anchor.name, status: "success" });
  } catch (error) {
    setState({
      message: error instanceof Error ? error.message : String(error),
      status: "error",
    });
  }
}

async function runRestore({
  name,
  setState,
  dryRun,
  verbose,
}: {
  name?: string;
  setState: (state: RestoreState) => void;
  dryRun?: boolean;
  verbose?: boolean;
}) {
  try {
    // Check for accessibility permissions first
    const hasPermission = await checkPermission();
    if (!hasPermission) {
      setState({ status: "no_permission" });
      return;
    }

    if (name) {
      // If name is provided, load that specific anchor
      setState({ message: `Loading anchor: ${name}`, status: "loading" });
      const anchor = await getAnchor(name);
      await handleRestoreAnchor({ anchor, dryRun, setState, verbose });
      return;
    }

    // If no name provided, find anchors for current monitor setup
    setState({
      message: "Finding anchors for current monitor configuration...",
      status: "loading",
    });

    const monitors = await getMonitors();
    let anchors = await getAnchors({ monitors });

    if (anchors.length === 0) {
      const allAnchors = await getAnchors();
      setState({
        message: `Finding anchors for ${monitors.length} monitor configurations...`,
        status: "loading",
      });

      anchors = allAnchors.filter(
        (anchor) => anchor.monitors.length === monitors.length
      );

      if (anchors.length === 0) {
        setState({ status: "no_anchors" });
        return;
      }
    }

    if (anchors.length === 1) {
      // Only one anchor, use it directly
      await handleRestoreAnchor({
        anchor: anchors[0]!,
        dryRun,
        setState,
        verbose,
      });
      return;
    }

    // Multiple anchors, let user select
    setState({ anchors, status: "select_anchor" });
  } catch (error) {
    setState({
      message: error instanceof Error ? error.message : String(error),
      status: "error",
    });
  }
}

function RestoreCommand({ name, dryRun, verbose }: RestoreCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<RestoreState>({
    status: "checking_permissions",
  });

  // Exit after terminal states are rendered (except select_anchor which needs user input)
  useEffect(() => {
    const terminalStates = [
      "no_permission",
      "no_anchors",
      "dry_run",
      "success",
      "error",
    ];
    if (terminalStates.includes(state.status)) {
      const timer = setTimeout(exit, 50);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [state.status, exit]);

  useEffect(() => {
    runRestore({ dryRun, name, setState, verbose });
  }, [name, dryRun, verbose]);

  const handleSelect = async (item: { value: Anchor }) => {
    const anchor = item.value;

    await handleRestoreAnchor({ anchor, dryRun, setState, verbose });
  };

  switch (state.status) {
    case "checking_permissions": {
      return <Spinner message="Checking permissions..." />;
    }

    case "no_permission": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            Cannot restore anchor without accessibility permissions.
          </StatusMessage>
          <Text dimColor>Please grant permissions and try again.</Text>
        </Box>
      );
    }

    case "loading": {
      return <Spinner message={state.message} />;
    }

    case "select_anchor": {
      const items = state.anchors.map((anchor) => ({
        label: `${anchor.name} (${anchor.windows.length} windows, ${anchor.timestamp.toLocaleString()})`,
        value: anchor,
      }));

      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>Select a anchor to restore:</Text>
          <SelectInput items={items} onSelect={handleSelect} />
        </Box>
      );
    }

    case "no_anchors": {
      return (
        <Box flexDirection="column" gap={1}>
          <StatusMessage type="error">
            No saved anchors found for the current monitor configuration.
          </StatusMessage>
          <Text dimColor>
            {`Use 'anchor save' to save the layout for your current monitor configuration.`}
          </Text>
        </Box>
      );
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

    case "restoring": {
      return <Spinner message="Restoring anchor..." />;
    }

    case "success": {
      return (
        <StatusMessage type="success">
          Anchor restored: {state.anchorName}
        </StatusMessage>
      );
    }

    case "error": {
      return (
        <StatusMessage type="error">
          Failed to restore anchor: {state.message}
        </StatusMessage>
      );
    }

    default: {
      return null;
    }
  }
}

export const restoreCommand = new Command("restore")
  .description("Restore a saved anchor")
  .argument("[name]", "Name of the anchor to restore (optional)")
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
