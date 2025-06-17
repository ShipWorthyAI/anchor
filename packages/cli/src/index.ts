#!/usr/bin/env node

import { Command } from "commander";
import { listCommand } from "./commands/list.ts";
import { permissionsCommand } from "./commands/permissions.ts";
import { removeCommand } from "./commands/remove.ts";
import { restoreCommand } from "./commands/restore.ts";
import { saveCommand } from "./commands/save.ts";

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
