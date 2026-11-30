import { getAnchor, getAnchors, getMonitors } from "@shipworthy/anchor";
import type { Anchor } from "@shipworthy/anchor";
import { Command } from "commander";
import { render, useApp } from "ink";
import { useEffect, useState } from "react";

import {
  AnchorDetails,
  AnchorsList,
  Spinner,
  StatusMessage,
} from "../components/index.ts";

export type ListState =
  | { status: "loading" }
  | { status: "summary"; anchors: Anchor[] }
  | { status: "detailed"; anchor: Anchor }
  | { status: "error"; message: string };

interface ListCommandProps {
  name?: string;
  all?: boolean;
}

export function getListExitCode(state: ListState): number {
  return state.status === "error" ? 1 : 0;
}

function ListCommand({ name, all }: ListCommandProps) {
  const { exit } = useApp();
  const [state, setState] = useState<ListState>({ status: "loading" });
  const exitCode = getListExitCode(state);

  // Exit after terminal states are rendered
  useEffect(() => {
    if (state.status !== "loading") {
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
    async function run() {
      try {
        if (name) {
          // Show detailed view for that anchor
          const anchor = await getAnchor(name);
          setState({ anchor, status: "detailed" });
          return;
        }

        // Otherwise, show summary table
        let anchors: Anchor[];

        if (all) {
          anchors = await getAnchors();
        } else {
          const monitors = await getMonitors();
          anchors = await getAnchors({ monitors });
        }

        setState({ anchors, status: "summary" });
      } catch (error) {
        setState({
          message: error instanceof Error ? error.message : String(error),
          status: "error",
        });
      }
    }

    run();
  }, [name, all]);

  switch (state.status) {
    case "loading": {
      return <Spinner message="Loading anchors..." />;
    }

    case "summary": {
      return <AnchorsList anchors={state.anchors} />;
    }

    case "detailed": {
      return <AnchorDetails anchor={state.anchor} />;
    }

    case "error": {
      return (
        <StatusMessage type="error">
          Failed to list anchors: {state.message}
        </StatusMessage>
      );
    }

    default: {
      return null;
    }
  }
}

export function createListCommand(): Command {
  return new Command("list")
    .description("List saved window anchors")
    .argument("[name]", "anchor name to show detailed view")
    .option("--all", "List all anchors regardless of monitor configuration")
    .action(async (name: string | undefined, options: { all?: boolean }) => {
      const { waitUntilExit } = render(
        <ListCommand name={name} all={options.all} />
      );

      await waitUntilExit();
    });
}

export const listCommand = createListCommand();
