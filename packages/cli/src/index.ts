#!/usr/bin/env node

import { Command } from "commander";

import { listCommand } from "./commands/list.tsx";
import { permissionsCommand } from "./commands/permissions.tsx";
import { removeCommand } from "./commands/remove.tsx";
import { restoreCommand } from "./commands/restore.tsx";
import { saveCommand } from "./commands/save.tsx";

const program = new Command();

program
  .name("anchor")
  .description("⚓️ Anchor your app window positions")
  .version("0.1.0");

// Add commands
program.addCommand(saveCommand);
program.addCommand(listCommand);
program.addCommand(restoreCommand);
program.addCommand(removeCommand);
program.addCommand(permissionsCommand);

// Parse and execute
program.parse(process.argv);
