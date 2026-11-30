import { Anchor, captureCurrentLayout, getAnchors } from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useEffect, useState } from "react";

import { AnchorDetails, Spinner, StatusMessage } from "../components/index.ts";

export type SaveState =
  | { status: "checking_permissions" }
  | { status: "no_permission" }
  | { status: "saving"; message: string }
  | { status: "dry_run"; anchor: Anchor }
  | { status: "success"; anchor: Anchor; isUpdate: boolean; verbose: boolean }
  | { status: "error"; message: string };

interface SaveCommandProps {
  name?: string;
  dryRun?: boolean;
  verbose?: boolean;
}

export function getSaveExitCode(state: SaveState): number {
  if (state.status === "no_permission" || state.status === "error") {
    return 1;
  }

  return 0;
}

export interface SaveDeps {
  captureCurrentLayout: typeof captureCurrentLayout;
  getAnchors: typeof getAnchors;
  createAnchor: (config: ConstructorParameters<typeof Anchor>[0]) => Anchor;
}

const defaultSaveDeps: SaveDeps = {
  captureCurrentLayout,
  createAnchor: (config) => new Anchor(config),
  getAnchors,
};

export async function runSave({
  name,
  dryRun,
  verbose,
  setState,
  deps = defaultSaveDeps,
}: {
  name?: string;
  dryRun?: boolean;
  verbose?: boolean;
  setState: (state: SaveState) => void;
  deps?: SaveDeps;
}) {
  try {
    setState({ message: "Getting current windows...", status: "saving" });

    const { monitors, windows } = await deps.captureCurrentLayout();

    setState({
      message: "Checking for existing layout...",
      status: "saving",
    });

    // Check if this layout already exists
    const existingAnchors = name ? await deps.getAnchors({ name }) : [];
    let [anchor] = existingAnchors;

    const isUpdate = Boolean(anchor);

    if (anchor) {
      // Update existing layout
      anchor.name = name || anchor.name;
      anchor.timestamp = new Date();
      anchor.applyCapturedLayout(monitors, windows);
    } else {
      // Create new layout
      anchor = deps.createAnchor({
        monitors,
        name,
        timestamp: new Date(),
        windows,
      });
    }

    if (dryRun) {
      setState({ anchor, status: "dry_run" });
      return;
    }

    setState({ message: "Saving layout...", status: "saving" });

    await anchor.save();

    setState({
      anchor,
      isUpdate,
      status: "success",
      verbose: Boolean(verbose),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("Accessibility permission is required")) {
      setState({ status: "no_permission" });
      return;
    }
    setState({
      message,
      status: "error",
    });
  }
}

function SaveCommand({ name, dryRun, verbose }: SaveCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<SaveState>({
    status: "checking_permissions",
  });
  const exitCode = getSaveExitCode(state);

  // Exit after terminal states are rendered
  useEffect(() => {
    const terminalStates = ["no_permission", "dry_run", "success", "error"];
    if (terminalStates.includes(state.status)) {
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
  }, [state.status, exitCode, exit]);

  useEffect(() => {
    runSave({ dryRun, name, setState, verbose });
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

          {state.verbose ? (
            <Box flexDirection="column">
              <Text dimColor>
                {`ID: ${state.anchor.id} | Monitors: ${state.anchor.monitors.length} | Windows: ${state.anchor.windows.length} | Hash: ${state.anchor.monitorsHash}`}
              </Text>
            </Box>
          ) : null}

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

export function createSaveCommand(): Command {
  return new Command("save")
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
      }
    );
}

export const saveCommand = createSaveCommand();
