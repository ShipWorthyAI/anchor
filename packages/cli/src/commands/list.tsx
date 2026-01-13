import {
  getMonitorAnchors,
  type LayoutAnchor,
  list,
  load,
} from "@shipworthy/anchor";
import { Command } from "commander";
import { render, useApp } from "ink";
import { useEffect, useState } from "react";
import {
  AnchorDetails,
  AnchorsList,
  Spinner,
  StatusMessage,
} from "../components/index.ts";

function _formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

type ListState =
  | { status: "loading" }
  | { status: "summary"; layouts: LayoutAnchor[] }
  | { status: "detailed"; layout: LayoutAnchor }
  | { status: "error"; message: string };

interface ListCommandProps {
  name?: string;
  all?: boolean;
}

function ListCommand({ name, all }: ListCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<ListState>({ status: "loading" });

  // Exit after terminal states are rendered
  useEffect(() => {
    if (state.status !== "loading") {
      const timer = setTimeout(exit, 50);
      return () => clearTimeout(timer);
    }
  }, [state.status, exit]);

  useEffect(() => {
    async function run() {
      try {
        if (name) {
          // Show detailed view for that layout
          const layout = await load(name);
          setState({ status: "detailed", layout });
          return;
        }

        // Otherwise, show summary table
        let layouts: LayoutAnchor[];

        if (all) {
          layouts = await list();
        } else {
          const monitors = await getMonitorAnchors();
          layouts = await list({ monitors });
        }

        setState({ status: "summary", layouts });
      } catch (error) {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    run();
  }, [name, all]);

  switch (state.status) {
    case "loading":
      return <Spinner message="Loading layouts..." />;

    case "summary":
      return <AnchorsList anchors={state.layouts} />;

    case "detailed":
      return <AnchorDetails anchor={state.layout} />;

    case "error":
      return (
        <StatusMessage type="error">
          Failed to list layouts: {state.message}
        </StatusMessage>
      );
  }
}

export const listCommand = new Command("list")
  .description("List saved window anchors")
  .argument("[name]", "Layout name to show detailed view")
  .option("--all", "List all anchors regardless of monitor configuration")
  .action(async (name: string | undefined, options: { all?: boolean }) => {
    const { waitUntilExit } = render(
      <ListCommand name={name} all={options.all} />
    );

    await waitUntilExit();
  });
