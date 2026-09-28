import { checkPermission, promptAccessibility } from "@shipworthy/anchor";
import { createServer } from "tauri-plugin-tauribun";

import { router } from "./router";

try {
  if (!(await checkPermission())) {
    await promptAccessibility();
  }
} catch {
  // Don't block the RPC server if the trust probe fails.
}

createServer("anchor-server", router);
