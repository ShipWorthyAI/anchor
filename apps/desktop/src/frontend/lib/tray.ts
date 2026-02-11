import { defaultWindowIcon } from "@tauri-apps/api/app";
import { Menu, MenuItem, PredefinedMenuItem } from "@tauri-apps/api/menu";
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

let trayIcon: TrayIcon | null = null;

if (import.meta.hot) {
  import.meta.hot.accept(() => {
    trayIcon = import.meta.hot.data.trayIcon ?? trayIcon;
  });
}

export async function initTray() {
  await refreshTrayMenu();
}

export async function refreshTrayMenu() {
  const anchors = await client.orpc.anchors.list();

  const menuItems = [
    await MenuItem.new({ text: "Anchors", enabled: false }),
    await PredefinedMenuItem.new({ item: "Separator" }),
    // Dynamic anchor items
    ...(await Promise.all(
      anchors.slice(0, 5).map((anchor) =>
        MenuItem.new({
          text: anchor.name,
          action: () => client.orpc.anchors.restore({ name: anchor.name }),
        })
      )
    )),
    await PredefinedMenuItem.new({ item: "Separator" }),
    await MenuItem.new({
      text: "Save...",
      action: async () => {
        await client.orpc.anchors.save();
      },
    }),
    await MenuItem.new({
      text: "Settings",
      action: async () => {
        const win = getCurrentWindow();
        const [cursor, size] = await Promise.all([
          cursorPosition(),
          win.outerSize(),
        ]);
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
        await win.show();
        await win.setFocus();
      },
    }),
    await PredefinedMenuItem.new({ item: "Separator" }),
    await MenuItem.new({
      text: "Quit",
      action: async () => {
        await exit(0);
      },
    }),
  ];

  const menu = await Menu.new({ items: menuItems });

  if (trayIcon) {
    await trayIcon.setMenu(menu);
    return;
  }

  const defaultIcon = await defaultWindowIcon();
  trayIcon = await TrayIcon.new({
    icon: defaultIcon!,
    menu,
    showMenuOnLeftClick: true,
  });
  import.meta.hot.data.trayIcon = trayIcon;
}
