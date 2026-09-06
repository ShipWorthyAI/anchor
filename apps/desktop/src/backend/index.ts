import { createServer } from "tauri-plugin-tauribun";

import { router } from "./router";

createServer("anchor-server", router);
