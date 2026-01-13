import { remove } from "@shipworthy/anchor";
import { Command } from "commander";
import { Box, render, Text, useApp } from "ink";
import { useCallback, useEffect, useState } from "react";
import { ConfirmInput, Spinner, StatusMessage } from "../components/index.ts";

type RemoveState =
  | { status: "confirm" }
  | { status: "removing" }
  | { status: "success" }
  | { status: "cancelled" }
  | { status: "error"; message: string };

interface RemoveCommandProps {
  name: string;
  force?: boolean;
}

function RemoveCommand({ name, force }: RemoveCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<RemoveState>(
    force ? { status: "removing" } : { status: "confirm" }
  );

  const performRemove = useCallback(async () => {
    try {
      await remove(name);
      setState({ status: "success" });
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }, [name]);

  // Exit after terminal states are rendered
  useEffect(() => {
    const terminalStates = ["success", "cancelled", "error"];
    if (terminalStates.includes(state.status)) {
      const timer = setTimeout(exit, 50);
      return () => clearTimeout(timer);
    }
  }, [state.status, exit]);

  // If force mode, start removal immediately
  useEffect(() => {
    if (force && state.status === "removing") {
      performRemove();
    }
  }, [force, state.status, performRemove]);

  const handleConfirm = async (confirmed: boolean) => {
    if (!confirmed) {
      setState({ status: "cancelled" });
      return;
    }

    setState({ status: "removing" });
    await performRemove();
  };

  switch (state.status) {
    case "confirm":
      return (
        <Box flexDirection="column" gap={1}>
          <Text>
            Are you sure you want to remove layout{" "}
            <Text bold color="yellow">
              {name}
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
      return <Spinner message={`Removing layout: ${name}`} />;

    case "success":
      return (
        <StatusMessage type="success">Layout removed: {name}</StatusMessage>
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
  .argument("<name>", "Name of the layout to remove")
  .option("-f, --force", "Skip confirmation prompt")
  .action(async (name: string, options?: { force?: boolean }) => {
    const { waitUntilExit } = render(
      <RemoveCommand name={name} force={options?.force} />
    );

    await waitUntilExit();
  });
