import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { createClient } from "tauri-plugin-tauribun";

import type { Router } from "../../backend/router";

export const client = createClient<Router>("anchor-server");
export const queryUtils = createTanstackQueryUtils(client.orpc);
