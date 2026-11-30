#!/usr/bin/env bun

import { Command } from "commander";

import packageJson from "../package.json" with { type: "json" };
import { createListCommand } from "./commands/list.tsx";
import { createPermissionsCommand } from "./commands/permissions.tsx";
import { createRemoveCommand } from "./commands/remove.tsx";
import { createRestoreCommand } from "./commands/restore.tsx";
import { createSaveCommand } from "./commands/save.tsx";

export function createProgram(): Command {
  const program = new Command();

  program
    .name("anchor")
    .description("⚓️ Anchor your app window positions")
    .version(packageJson.version);

  program.addCommand(createSaveCommand());
  program.addCommand(createListCommand());
  program.addCommand(createRestoreCommand());
  program.addCommand(createRemoveCommand());
  program.addCommand(createPermissionsCommand());

  return program;
}

if (import.meta.main) {
  createProgram().parse(process.argv);
}
