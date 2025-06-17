import { remove } from "@shipworthy/anchor";
import { Command } from "commander";

export const removeCommand = new Command("remove")
  .description("Remove a saved window layout")
  .argument("<name>", "Name of the layout to remove")
  .action(async (name: string) => {
    try {
      await remove(name);
      console.log(`✅ Layout removed: ${name}`);
    } catch (error) {
      console.error(`❌ Failed to remove layout: ${error}`);
      process.exit(1);
    }
  });
