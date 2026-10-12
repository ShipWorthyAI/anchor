import type { AnchorConfig } from "@shipworthy/anchor";
import { show as showApp } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import {
  Menu,
  MenuItem,
  PredefinedMenuItem,
  Submenu,
} from "@tauri-apps/api/menu";
import { TrayIcon } from "@tauri-apps/api/tray";
import {
  cursorPosition,
  getCurrentWindow,
  monitorFromPoint,
  PhysicalPosition,
  primaryMonitor,
} from "@tauri-apps/api/window";
import { exit } from "@tauri-apps/plugin-process";
import { toast } from "sonner";

import { client } from "./orpc";

let handlers:
  | {
      showAnchors: (layout?: AnchorConfig) => void;
      onSaved: () => Promise<void>;
    }
  | undefined;
let saving = false;

async function showSettings() {
  const win = getCurrentWindow();
  const [cursor, size] = await Promise.all([cursorPosition(), win.outerSize()]);

  const monitor = await monitorFromPoint(cursor.x, cursor.y);
  const targetMonitor = monitor ?? (await primaryMonitor());

  if (targetMonitor) {
    const { workArea } = targetMonitor;
    const x = Math.round(
      workArea.position.x + (workArea.size.width - size.width) / 2
    );
    const y = Math.round(
      workArea.position.y + (workArea.size.height - size.height) / 2
    );
    await win.setPosition(new PhysicalPosition(x, y));
  }

  await showApp();
  await win.show();
  await win.setFocus();
}

export async function refreshTrayMenu() {
  const anchors = await client.orpc.anchors.list({ matchingMonitors: true });

  const anchorItems = await Promise.all(
    anchors.map(async (anchor) =>
      MenuItem.new({
        action: async () => {
          try {
            const result = await client.orpc.anchors.restore({
              name: anchor.name,
            });
            if (result.adjustedWindows.length) {
              toast.warning(
                `Restored ${anchor.name}. ${result.adjustedWindows.length} window(s) kept sizes allowed by their apps.`
              );
            } else {
              toast.success(`Restored ${anchor.name}.`);
            }
          } catch (error) {
            await showSettings();
            toast.error(
              error instanceof Error
                ? error.message
                : "Unable to restore anchor"
            );
          } finally {
            await handlers?.onSaved();
            await refreshTrayMenu();
          }
        },
        text: anchor.name,
      })
    )
  );

  const menuItems = [
    ...(anchorItems.length > 0
      ? [
          await MenuItem.new({ enabled: false, text: "Anchors" }),
          ...anchorItems.slice(0, 3),
          ...(anchorItems.length > 3
            ? [
                await Submenu.new({
                  items: anchorItems.slice(3),
                  text: "View more",
                }),
              ]
            : []),
          await PredefinedMenuItem.new({ item: "Separator" }),
        ]
      : []),

    await MenuItem.new({
      action: async () => {
        if (saving) {
          return;
        }
        saving = true;
        try {
          const current = await client.orpc.anchors.list({
            matchingMonitors: true,
          });
          if (current.length === 1) {
            const anchor = await client.orpc.anchors.save({
              name: current[0]!.name,
            });
            toast.success(`Saved current layout to ${anchor.name}.`);
            await handlers?.onSaved();
            await refreshTrayMenu();
          } else {
            const layout =
              current.length === 0
                ? await client.orpc.anchors.preview()
                : undefined;
            handlers?.showAnchors(layout);
            await showSettings();
          }
        } catch (error) {
          handlers?.showAnchors();
          await showSettings();
          toast.error(
            error instanceof Error ? error.message : "Unable to save anchor"
          );
        } finally {
          saving = false;
        }
      },
      text: "Save...",
    }),

    await MenuItem.new({
      action: async () => {
        await showSettings();
      },
      text: "Settings",
    }),

    await PredefinedMenuItem.new({ item: "Separator" }),

    await MenuItem.new({
      action: async () => {
        await exit(0);
      },
      text: "Quit",
    }),
  ];

  const menu = await Menu.new({ items: menuItems });

  const trayIcon = await TrayIcon.getById("anchor-desktop");
  if (!trayIcon) {
    throw new Error("Menubar tray icon was not created");
  }

  await trayIcon.setMenu(menu);
}

export async function initTray(callbacks: NonNullable<typeof handlers>) {
  handlers = callbacks;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  const unlisten = await listen("monitors-changed", () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      void (async () => {
        try {
          await callbacks.onSaved();
          await refreshTrayMenu();
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Unable to refresh monitor configuration"
          );
        }
      })();
    }, 500);
  });
  try {
    await refreshTrayMenu();
  } catch (error) {
    unlisten();
    throw error;
  }
  return () => {
    clearTimeout(refreshTimer);
    unlisten();
  };
}
