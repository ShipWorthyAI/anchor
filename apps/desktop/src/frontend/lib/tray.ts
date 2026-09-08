import { show as showApp } from "@tauri-apps/api/app";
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

import { client } from "./orpc";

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
        action: async () => client.orpc.anchors.restore({ name: anchor.name }),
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
        try {
          await client.orpc.anchors.save();
          await refreshTrayMenu();
        } catch {
          await showSettings();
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

export async function initTray() {
  await refreshTrayMenu();
}
