import { Anchor, getAnchors } from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useCallback, useEffect, useState } from "react";

import { ConfirmInput, Spinner, StatusMessage } from "../components/index.ts";
import { SelectInput } from "../components/SelectInput.tsx";

export type RemoveState =
  | { status: "loading" }
  | { status: "select_anchor"; anchors: Anchor[] }
  | { status: "no_anchors" }
  | { status: "confirm"; name: string }
  | { status: "removing"; name: string }
  | { status: "success"; name: string }
  | { status: "cancelled" }
  | { status: "error"; message: string };

interface RemoveCommandProps {
  name?: string;
  force?: boolean;
}

export function getRemoveExitCode(state: RemoveState): number {
  if (state.status === "no_anchors" || state.status === "error") {
    return 1;
  }

  return 0;
}

function getInitialRemoveState(name?: string, force?: boolean): RemoveState {
  if (!name) {
    return { status: "loading" };
  }

  if (force) {
    return { name, status: "removing" };
  }

  return { name, status: "confirm" };
}

function RemoveCommand({ name, force }: RemoveCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<RemoveState>(() =>
    getInitialRemoveState(name, force)
  );
  const exitCode = getRemoveExitCode(state);

  const performRemove = useCallback(async (anchorName: string) => {
    try {
      await Anchor.remove(anchorName);
      setState({ name: anchorName, status: "success" });
    } catch (error) {
      setState({
        message: error instanceof Error ? error.message : String(error),
        status: "error",
      });
    }
  }, []);

  // Exit after terminal states are rendered (except select_anchor which needs user input)
  useEffect(() => {
    const terminalStates = ["success", "cancelled", "error", "no_anchors"];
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

  // Load anchors if no name provided, or force-remove a named anchor
  useEffect(() => {
    async function loadAnchors() {
      try {
        if (name && force) {
          await performRemove(name);
          return;
        }

        if (name) {
          return;
        }

        const anchors = await getAnchors();
        if (anchors.length === 0) {
          setState({ status: "no_anchors" });
        } else {
          setState({ anchors, status: "select_anchor" });
        }
      } catch (error) {
        setState({
          message: error instanceof Error ? error.message : String(error),
          status: "error",
        });
      }
    }

    loadAnchors();
  }, [force, name, performRemove]);

  const handleSelect = (item: { value: Anchor }) => {
    const anchor = item.value;
    if (force) {
      setState({ name: anchor.name, status: "removing" });
      performRemove(anchor.name);
    } else {
      setState({ name: anchor.name, status: "confirm" });
    }
  };

  const handleConfirm = async (confirmed: boolean) => {
    if (!confirmed) {
      setState({ status: "cancelled" });
      return;
    }

    if (state.status !== "confirm") {
      return;
    }

    setState({ name: state.name, status: "removing" });
    await performRemove(state.name);
  };

  switch (state.status) {
    case "loading": {
      return <Spinner message="Loading anchors..." />;
    }

    case "select_anchor": {
      const items = state.anchors.map((anchor) => ({
        label: `${anchor.name} (${anchor.windows.length} windows, ${anchor.timestamp.toLocaleString()})`,
        value: anchor,
      }));

      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>Select an anchor to remove:</Text>
          <SelectInput items={items} onSelect={handleSelect} />
        </Box>
      );
    }

    case "no_anchors": {
      return <StatusMessage type="info">No saved anchors found.</StatusMessage>;
    }

    case "confirm": {
      return (
        <Box flexDirection="column" gap={1}>
          <Text>
            Are you sure you want to remove anchor{" "}
            <Text bold color="yellow">
              {state.name}
            </Text>
            ?
          </Text>
          <Box>
            <Text dimColor>Type </Text>
            <Text color="green">y</Text>
            <Text dimColor> to confirm, </Text>
            <Text color="red">n</Text>
            <Text dimColor> to cancel: </Text>
            <ConfirmInput onSubmit={handleConfirm} />
          </Box>
        </Box>
      );
    }

    case "removing": {
      return <Spinner message={`Removing anchor: ${state.name}`} />;
    }

    case "success": {
      return (
        <StatusMessage type="success">
          Anchor removed: {state.name}
        </StatusMessage>
      );
    }

    case "cancelled": {
      return <StatusMessage type="info">Operation cancelled.</StatusMessage>;
    }

    case "error": {
      return (
        <StatusMessage type="error">
          Failed to remove anchor: {state.message}
        </StatusMessage>
      );
    }

    default: {
      return null;
    }
  }
}

export function createRemoveCommand(): Command {
  return new Command("remove")
    .description("Remove a saved window anchor")
    .argument("[name]", "Name of the anchor to remove (optional)")
    .option("-f, --force", "Skip confirmation prompt")
    .action(async (name?: string, options?: { force?: boolean }) => {
      const { waitUntilExit } = render(
        <RemoveCommand name={name} force={options?.force} />
      );

      await waitUntilExit();
    });
}

export const removeCommand = createRemoveCommand();
