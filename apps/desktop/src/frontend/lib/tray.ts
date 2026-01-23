import { defaultWindowIcon } from "@tauri-apps/api/app";
import { Menu, MenuItem, PredefinedMenuItem } from "@tauri-apps/api/menu";
import { TrayIcon } from "@tauri-apps/api/tray";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { client } from "./orpc";

let trayIcon: TrayIcon | null = null;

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
        await win.show();
        await win.setFocus();
      },
    }),
    await PredefinedMenuItem.new({ item: "Separator" }),
    await MenuItem.new({
      text: "Quit",
      action: async () => {
        const win = getCurrentWindow();
        await win.close();
      },
    }),
  ];

  const menu = await Menu.new({ items: menuItems });

  if (trayIcon) {
    await trayIcon.setMenu(menu);
  } else {
    trayIcon = await TrayIcon.new({
      icon: (await defaultWindowIcon())!,
      menu,
      showMenuOnLeftClick: true,
    });
  }
}
