import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { toast } from "sonner";
import { createClient } from "tauri-plugin-tauribun";

import type { Router } from "../../backend/router";

export const client = createClient<Router>("anchor-server");
export const queryUtils = createTanstackQueryUtils(client.orpc);

export async function openAnchorInCursor(name: string) {
  try {
    await client.orpc.anchors.openInCursor({ name });
  } catch (error) {
    toast.error(
      error instanceof Error
        ? error.message
        : "Unable to open anchor in Cursor."
    );
  }
}
