import { ORPCError, os } from "@orpc/server";
import {
  Anchor,
  AnchorConfigSchema,
  AnchorLocationSchema,
  AnchorMonitorSchema,
  AnchorWindowSchema,
  captureCurrentLayout,
  checkPermission,
  getAnchor,
  getAnchors,
  getMonitors,
  getWindows,
  hashWindow,
  openAccessibilityPreferences,
} from "@shipworthy/anchor";
import type { AnchorWindow } from "@shipworthy/anchor";
import { $ } from "bun";
import * as z from "zod";

import { sameWindowConfig, sameWindowIdentity } from "../shared/window-layout";

const trashScript = `
ObjC.import("Foundation");
function run(args) {
  const error = Ref();
  const url = $.NSURL.fileURLWithPath(args[0]);
  if (!$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError(url, null, error)) {
    throw new Error(ObjC.unwrap(error[0].localizedDescription));
  }
}
`;

// Schema for anchor list summary (lightweight)
const AnchorSummarySchema = z.object({
  isCurrent: z.boolean(),
  location: AnchorLocationSchema.optional(),
  appsCount: z.number(),
  monitorsCount: z.number(),
  name: z.string(),
  timestamp: z.coerce.date(),
  windowsCount: z.number(),
});

const MonitorSummarySchema = AnchorMonitorSchema.extend({
  anchorNames: z.array(z.string()),
});

export type Router = typeof router;

export const router = {
  anchors: {
    openInCursor: os
      .input(z.object({ name: z.string() }))
      .output(z.object({ success: z.boolean() }))
      .handler(async ({ input }) => {
        const filePath = await Anchor.getFilePath(input.name);
        await $`open -a Cursor ${filePath}`.quiet();
        return { success: true };
      }),
    saveWindow: os
      .input(
        z.object({
          name: z.string(),
          currentWindow: AnchorWindowSchema,
          anchorWindow: AnchorWindowSchema.optional(),
        })
      )
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const layout = await captureCurrentLayout();
        const candidates = layout.windows.filter(
          (window) =>
            window.id === input.currentWindow.id &&
            sameWindowIdentity(window, input.currentWindow)
        );
        const matching =
          candidates.length === 1
            ? candidates
            : candidates.filter((window) =>
                sameWindowConfig(window, input.currentWindow)
              );
        if (matching.length !== 1) {
          throw new ORPCError("CONFLICT", {
            message:
              "The selected window is no longer available or is ambiguous. Refresh and try again.",
          });
        }
        const currentWindow = matching[0]!;
        const monitor = layout.monitors.find(
          (display) => display.id === currentWindow.monitorId
        );
        if (!monitor) {
          throw new ORPCError("CONFLICT", {
            message: "The selected window's monitor is no longer available.",
          });
        }
        const anchor = await getAnchor(input.name);
        try {
          await anchor.saveWindow(currentWindow, monitor, input.anchorWindow);
        } catch (error) {
          throw new ORPCError("CONFLICT", {
            message:
              error instanceof Error ? error.message : "Unable to save window",
          });
        }
        return anchor.config;
      }),
    removeWindow: os
      .input(z.object({ name: z.string(), anchorWindow: AnchorWindowSchema }))
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const anchor = await getAnchor(input.name);
        await anchor.removeWindow(input.anchorWindow);
        return anchor.config;
      }),
    preview: os
      .output(AnchorConfigSchema)
      .handler(async () => new Anchor(await captureCurrentLayout()).config),

    create: os
      .input(
        z.object({
          name: z
            .string()
            .trim()
            .min(1)
            .regex(
              /[a-zA-Z0-9]/,
              "Anchor name must contain letters or numbers"
            ),
          monitors: z.array(AnchorMonitorSchema),
          windows: z.array(AnchorWindowSchema).min(1),
        })
      )
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const anchor = new Anchor(input);
        const anchors = await getAnchors();
        if (anchors.some((saved) => saved.id === anchor.id)) {
          throw new Error(`An anchor named '${input.name}' already exists`);
        }
        await anchor.save();
        return anchor.config;
      }),

    openLocation: os
      .input(z.object({ name: z.string() }))
      .output(z.object({ success: z.boolean() }))
      .handler(async ({ input }) => {
        const { location } = await getAnchor(input.name);
        if (!location) {
          return { success: false };
        }
        const url = `https://maps.apple.com/?ll=${location.latitude},${location.longitude}&q=Saved%20Anchor`;
        await $`open ${url}`.quiet();
        return { success: true };
      }),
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
        summary: "List saved anchors",
      })
      .input(z.object({ matchingMonitors: z.boolean().optional() }).optional())
      .output(z.array(AnchorSummarySchema))
      .handler(async ({ input }) => {
        const [anchors, monitors] = await Promise.all([
          getAnchors(),
          getMonitors(),
        ]);
        return anchors
          .filter(
            (anchor) =>
              !input?.matchingMonitors || anchor.matchesMonitors(monitors)
          )
          .map((anchor) => ({
            isCurrent: anchor.matchesMonitors(monitors),
            location: anchor.location,
            name: anchor.name,
            timestamp: anchor.timestamp,
            monitorsCount: anchor.monitors.length,
            windowsCount: anchor.windows.length,
            appsCount: new Set(anchor.windows.map((window) => window.appName))
              .size,
          }))
          .sort(
            (a, b) =>
              Number(b.isCurrent) - Number(a.isCurrent) ||
              b.timestamp.getTime() - a.timestamp.getTime()
          );
      }),

    archive: os
      .route({
        method: "POST",
        path: "/anchors/{name}/archive",
        summary: "Move a saved anchor to Trash",
      })
      .input(z.object({ name: z.string() }))
      .output(z.object({ success: z.boolean() }))
      .handler(async ({ input }) => {
        const filePath = await Anchor.getFilePath(input.name);
        await $`osascript -l JavaScript -e ${trashScript} ${filePath}`.quiet();
        return { success: true };
      }),

    rename: os
      .route({
        method: "PATCH",
        path: "/anchors/{name}",
        summary: "Rename a saved anchor",
      })
      .input(z.object({ name: z.string(), newName: z.string() }))
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const anchor = await getAnchor(input.name);
        await anchor.rename(input.newName);
        return anchor.config;
      }),

    restore: os
      .route({
        method: "POST",
        path: "/anchors/{name}/restore",
        summary: "Restore windows to a saved anchor layout",
      })
      .input(
        z.object({
          name: z.string(),
          window: z
            .object({
              anchorWindow: AnchorWindowSchema,
              currentWindow: AnchorWindowSchema,
            })
            .optional(),
        })
      )
      .output(
        AnchorConfigSchema.extend({
          adjustedWindows: z.array(AnchorWindowSchema),
        })
      )
      .handler(async ({ input }) => {
        if (!(await checkPermission())) {
          await openAccessibilityPreferences();
          throw new Error(
            "Accessibility permission is required to restore window layouts. Enable Anchor in System Settings > Privacy & Security > Accessibility, then try again."
          );
        }

        const anchor = await getAnchor(input.name);
        const result = await anchor.restore(input.window);
        return { ...anchor.config, ...result };
      }),

    save: os
      .route({
        method: "POST",
        path: "/anchors",
        summary:
          "Save the current window layout, merging it into an existing named anchor",
      })
      .input(z.object({ name: z.string().optional() }).optional())
      .output(AnchorConfigSchema)
      .handler(async ({ input }) => {
        const { monitors, windows } = await captureCurrentLayout();
        const [existing] = input?.name
          ? await getAnchors({ name: input.name })
          : [];

        if (existing) {
          existing.timestamp = new Date();
          existing.applyCapturedLayout(monitors, windows);
          await existing.save();
          return existing.config;
        }

        const anchor = new Anchor({
          name: input?.name,
          monitors,
          windows,
        });
        await anchor.save();
        return anchor.config;
      }),
  },

  permissions: {
    check: os
      .route({
        method: "GET",
        path: "/permissions",
        summary: "Check whether Accessibility permission is granted",
      })
      .output(z.object({ granted: z.boolean() }))
      .handler(async () => ({
        granted: await checkPermission(),
      })),

    request: os
      .route({
        method: "POST",
        path: "/permissions/request",
        summary: "Open System Settings to grant Accessibility permission",
      })
      .output(z.object({ granted: z.boolean() }))
      .handler(async () => {
        const granted = await checkPermission();
        if (!granted) {
          await openAccessibilityPreferences();
        }
        return { granted };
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
      .output(z.array(MonitorSummarySchema))
      .handler(async () => {
        const anchors = await getAnchors();
        const monitors = new Map<
          string,
          z.infer<typeof MonitorSummarySchema>
        >();

        for (const anchor of anchors) {
          for (const monitor of anchor.monitors) {
            const key = new Anchor({ monitors: [monitor] }).monitorsHash;
            const savedMonitor = monitors.get(key);
            if (savedMonitor) {
              if (!savedMonitor.anchorNames.includes(anchor.name)) {
                savedMonitor.anchorNames.push(anchor.name);
              }
            } else {
              monitors.set(key, { ...monitor, anchorNames: [anchor.name] });
            }
          }
        }

        return [...monitors.values()].sort((a, b) =>
          a.name.localeCompare(b.name)
        );
      }),
  },

  windows: {
    current: os
      .output(
        z.object({
          monitors: z.array(AnchorMonitorSchema),
          windows: z.array(AnchorWindowSchema),
        })
      )
      .handler(async () => {
        if (!(await checkPermission())) {
          throw new ORPCError("FORBIDDEN", {
            message:
              "Accessibility permission is required to read current windows.",
          });
        }
        const monitorsPromise = getMonitors();
        const windows = await getWindows(monitorsPromise);
        return { monitors: await monitorsPromise, windows };
      }),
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
