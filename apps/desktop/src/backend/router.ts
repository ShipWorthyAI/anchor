import { os } from "@orpc/server";
import {
  Anchor,
  AnchorConfigSchema,
  AnchorMonitorSchema,
  AnchorWindowSchema,
  getAnchor,
  getAnchors,
  getMonitors,
  getWindows,
  hashWindow,
} from "@shipworthy/anchor";
import type { AnchorMonitor, AnchorWindow } from "@shipworthy/anchor";
import * as z from "zod";

// Schema for anchor list summary (lightweight)
const AnchorSummarySchema = z.object({
  appsCount: z.number(),
  monitorsCount: z.number(),
  name: z.string(),
  timestamp: z.coerce.date(),
  windowsCount: z.number(),
});

export type Router = typeof router;

export const router = {
  anchors: {
    get: os
      .route({
        method: "GET",
        path: "/anchors/{name}",
        summary: "Get a specific anchor by name",
      })
      .input(z.object({ name: z.string() }))
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const anchor = await getAnchor(input.name);
        return anchor.config;
      }),

    list: os
      .route({
        method: "GET",
        path: "/anchors",
        summary: "List all saved anchors",
      })
      .output(z.array(AnchorSummarySchema))
      .handler(async () => {
        const anchors = await getAnchors();
        return anchors.map((anchor) => ({
          name: anchor.name,
          timestamp: anchor.timestamp,
          monitorsCount: anchor.monitors.length,
          windowsCount: anchor.windows.length,
          appsCount: Object.keys(
            Object.groupBy(anchor.windows, (window) => window.appName)
          ).length,
        }));
      }),

    remove: os
      .route({
        method: "DELETE",
        path: "/anchors/{name}",
        summary: "Remove a saved anchor",
      })
      .input(z.object({ name: z.string() }))
      .output(z.object({ success: z.boolean() }))
      .handler(async ({ input }) => {
        await Anchor.remove(input.name);
        return { success: true };
      }),

    restore: os
      .route({
        method: "POST",
        path: "/anchors/{name}/restore",
        summary: "Restore windows to a saved anchor layout",
      })
      .input(z.object({ name: z.string() }))
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const anchor = await getAnchor(input.name);
        await anchor.restore();
        return anchor.config;
      }),

    save: os
      .route({
        method: "POST",
        path: "/anchors",
        summary: "Save current window layout as an anchor",
      })
      .input(z.object({ name: z.string().optional() }).optional())
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const monitors = await getMonitors();
        const windows = await getWindows(monitors);

        const anchor = new Anchor({
          name: input?.name,
          monitors,
          windows,
        });
        await anchor.save();
        return anchor.config;
      }),
  },

  apps: {
    list: os
      .route({
        method: "GET",
        path: "/apps",
        summary: "List apps for all anchors",
      })
      .output(
        z.array(
          z.object({
            name: z.string(),
            windows: z.array(AnchorWindowSchema),
          })
        )
      )
      .handler(async () => {
        const anchors = await getAnchors();
        const windows = anchors.flatMap((anchor) => anchor.windows);
        const windowsByAppName = Object.groupBy(
          windows,
          (window) => window.appName
        );

        return Object.entries(windowsByAppName)
          .map(([appName, appWindows]) => ({
            name: appName,
            windows: appWindows || [],
          }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }),
  },

  monitors: {
    list: os
      .route({
        method: "GET",
        path: "/monitors",
        summary: "List monitors for all anchors",
      })
      .output(z.array(AnchorMonitorSchema))
      .handler(async () => {
        const anchors = await getAnchors();
        const monitorHashes = new Set(
          anchors.map((anchor) => anchor.monitorsHash)
        );
        const monitors: AnchorMonitor[] = [];

        for (const monitorHash of monitorHashes) {
          const monitorsForHash = anchors.find(
            (anchor) => anchor.monitorsHash === monitorHash
          )?.monitors;
          if (monitorsForHash) {
            monitors.push(...monitorsForHash);
          }
        }

        return monitors.sort((a, b) => a.name.localeCompare(b.name));
      }),
  },

  windows: {
    list: os
      .route({
        method: "GET",
        path: "/windows",
        summary: "List windows for all anchors",
      })
      .output(z.array(AnchorWindowSchema))
      .handler(async () => {
        const anchors = await getAnchors();
        const windows = anchors
          .flatMap((anchor) => anchor.windows)
          .reduce<Record<string, AnchorWindow>>((acc, window) => {
            const id = hashWindow(window);
            if (!acc[id]) {
              acc[id] = window;
            }
            return acc;
          }, {});

        return Object.values(windows).sort((a, b) =>
          a.appName.localeCompare(b.appName)
        );
      }),
  },
};
