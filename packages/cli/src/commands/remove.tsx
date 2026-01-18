import { type LayoutAnchor, list, remove } from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useCallback, useEffect, useState } from "react";
import { ConfirmInput, Spinner, StatusMessage } from "../components/index.ts";
import { SelectInput } from "../components/SelectInput.tsx";

type RemoveState =
  | { status: "loading" }
  | { status: "select_layout"; layouts: LayoutAnchor[] }
  | { status: "no_layouts" }
  | { status: "confirm"; name: string }
  | { status: "removing"; name: string }
  | { status: "success"; name: string }
  | { status: "cancelled" }
  | { status: "error"; message: string };

interface RemoveCommandProps {
  name?: string;
  force?: boolean;
}

function RemoveCommand({ name, force }: RemoveCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<RemoveState>(
    name
      ? force
        ? { status: "removing", name }
        : { status: "confirm", name }
      : { status: "loading" }
  );

  const performRemove = useCallback(async (layoutName: string) => {
    try {
      await remove(layoutName);
      setState({ status: "success", name: layoutName });
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);

  // Exit after terminal states are rendered (except select_layout which needs user input)
  useEffect(() => {
    const terminalStates = ["success", "cancelled", "error", "no_layouts"];
    if (terminalStates.includes(state.status)) {
      const timer = setTimeout(exit, 50);
      return () => clearTimeout(timer);
    }
  }, [state.status, exit]);

  // Load layouts if no name provided
  useEffect(() => {
    if (state.status !== "loading") return;

    async function loadLayouts() {
      try {
        const layouts = await list();
        if (layouts.length === 0) {
          setState({ status: "no_layouts" });
        } else {
          setState({ status: "select_layout", layouts });
        }
      } catch (error) {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    loadLayouts();
  }, [state.status]);

  // If force mode, start removal immediately
  useEffect(() => {
    if (force && state.status === "removing") {
      performRemove(state.name);
    }
  }, [force, state, performRemove]);

  const handleSelect = (item: { value: LayoutAnchor }) => {
    const layout = item.value;
    if (force) {
      setState({ status: "removing", name: layout.name });
      performRemove(layout.name);
    } else {
      setState({ status: "confirm", name: layout.name });
    }
  };

  const handleConfirm = async (confirmed: boolean) => {
    if (!confirmed) {
      setState({ status: "cancelled" });
      return;
    }

    if (state.status !== "confirm") return;

    setState({ status: "removing", name: state.name });
    await performRemove(state.name);
  };

  switch (state.status) {
    case "loading":
      return <Spinner message="Loading layouts..." />;

    case "select_layout": {
      const items = state.layouts.map((layout) => ({
        label: `${layout.name} (${layout.windows.length} windows, ${layout.timestamp.toLocaleString()})`,
        value: layout,
      }));

      return (
        <Box flexDirection="column" gap={1}>
          <Text bold>Select a layout to remove:</Text>
          <SelectInput items={items} onSelect={handleSelect} />
        </Box>
      );
    }

    case "no_layouts":
      return <StatusMessage type="info">No saved layouts found.</StatusMessage>;

    case "confirm":
      return (
        <Box flexDirection="column" gap={1}>
          <Text>
            Are you sure you want to remove layout{" "}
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

    case "removing":
      return <Spinner message={`Removing layout: ${state.name}`} />;

    case "success":
      return (
        <StatusMessage type="success">
          Layout removed: {state.name}
        </StatusMessage>
      );

    case "cancelled":
      return <StatusMessage type="info">Operation cancelled.</StatusMessage>;

    case "error":
      return (
        <StatusMessage type="error">
          Failed to remove layout: {state.message}
        </StatusMessage>
      );
  }
}

export const removeCommand = new Command("remove")
  .description("Remove a saved window layout")
  .argument("[name]", "Name of the layout to remove (optional)")
  .option("-f, --force", "Skip confirmation prompt")
  .action(async (name?: string, options?: { force?: boolean }) => {
    const { waitUntilExit } = render(
      <RemoveCommand name={name} force={options?.force} />
    );

    await waitUntilExit();
  });
