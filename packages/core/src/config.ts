import { z } from "zod/v4";

import { AnchorLocationSchema } from "./location.ts";
import { AnchorMonitorSchema } from "./monitors.ts";
import { AnchorWindowSchema } from "./windows.ts";

export const AnchorConfigSchema = z.object({
  location: AnchorLocationSchema.optional(),
  monitors: z.array(AnchorMonitorSchema),
  name: z.string(),
  timestamp: z.coerce.date(),
  windows: z.array(AnchorWindowSchema),
});

export type AnchorConfig = z.infer<typeof AnchorConfigSchema>;
