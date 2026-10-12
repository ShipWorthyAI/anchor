import { afterEach, beforeEach, expect, mock, test } from "bun:test";

interface MenuEntry {
  text?: string;
  action?: () => Promise<unknown>;
}
let items: MenuEntry[] = [];
let matches = [{ name: "Home" }];
const layout = {
  name: "preview",
  timestamp: new Date(),
  monitors: [],
  windows: [],
};
const list = mock(async () => matches);
const save = mock(async ({ name }: { name: string }) => ({ ...layout, name }));
const preview = mock(async () => layout);
const show = mock(async () => {});
const showAnchors = mock(() => {});
const onSaved = mock(async () => {});
const success = mock(() => {});
const error = mock(() => {});
mock.module("../src/frontend/lib/orpc", () => ({
  client: { orpc: { anchors: { list, save, preview } } },
}));
let displayChanged: (() => void) | undefined;
let cleanup: (() => void) | undefined;
const unlisten = mock(() => {});
mock.module("@tauri-apps/api/event", () => ({
  // oxlint-disable-next-line promise/prefer-await-to-callbacks -- Tauri event API supplies a listener.
  listen: async (_name: string, callback: () => void) => {
    displayChanged = callback;
    return unlisten;
  },
}));
mock.module("sonner", () => ({ toast: { success, error } }));
mock.module("@tauri-apps/api/app", () => ({ show }));
mock.module("@tauri-apps/api/menu", () => ({
  Menu: {
    new: async ({ items: entries }: { items: MenuEntry[] }) => {
      items = entries;
      return entries;
    },
  },
  MenuItem: { new: async (options: MenuEntry) => options },
  PredefinedMenuItem: { new: async () => ({}) },
  Submenu: { new: async (options: MenuEntry) => options },
}));
mock.module("@tauri-apps/api/tray", () => ({
  TrayIcon: { getById: async () => ({ setMenu: async () => {} }) },
}));
mock.module("@tauri-apps/api/window", () => ({
  cursorPosition: async () => ({ x: 0, y: 0 }),
  getCurrentWindow: () => ({
    outerSize: async () => ({ width: 800, height: 600 }),
    show: async () => {},
    setFocus: async () => {},
  }),
  monitorFromPoint: async () => null,
  primaryMonitor: async () => null,
  PhysicalPosition: class {
    x: number;
    y: number;
    constructor(x: number, y: number) {
      this.x = x;
      this.y = y;
    }
  },
}));
mock.module("@tauri-apps/plugin-process", () => ({ exit: async () => {} }));
const { initTray } = await import("../src/frontend/lib/tray");

async function clickSave() {
  const action = items.find((item) => item.text === "Save...")?.action;
  expect(action).toBeDefined();
  await action!();
}
beforeEach(async () => {
  for (const fn of [
    list,
    save,
    preview,
    show,
    showAnchors,
    onSaved,
    success,
    error,
  ]) {
    fn.mockClear();
  }
  matches = [{ name: "Home" }];
  cleanup = await initTray({ showAnchors, onSaved });
});
test("one matching anchor updates it instead of creating an unnamed anchor", async () => {
  await clickSave();
  expect(save).toHaveBeenCalledWith({ name: "Home" });
  expect(preview).not.toHaveBeenCalled();
  expect(show).not.toHaveBeenCalled();
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(success).toHaveBeenCalledWith("Saved current layout to Home.");
});
test("multiple matches open settings without saving", async () => {
  matches = [{ name: "Home" }, { name: "Office" }];
  await clickSave();
  expect(save).not.toHaveBeenCalled();
  expect(preview).not.toHaveBeenCalled();
  expect(showAnchors).toHaveBeenCalledWith(undefined);
  expect(show).toHaveBeenCalledTimes(1);
});
test("no matches capture a preview before showing settings without saving", async () => {
  matches = [];
  await clickSave();
  expect(save).not.toHaveBeenCalled();
  expect(preview).toHaveBeenCalledTimes(1);
  expect(showAnchors).toHaveBeenCalledWith(layout);
  expect(preview.mock.invocationCallOrder[0]!).toBeLessThan(
    show.mock.invocationCallOrder[0]!
  );
});
test("rechecks monitor matches at click time", async () => {
  matches = [{ name: "Changed monitor setup" }];
  await clickSave();
  expect(save).toHaveBeenCalledWith({ name: "Changed monitor setup" });
});
test("failed capture opens settings with an error toast and writes nothing", async () => {
  matches = [];
  preview.mockImplementationOnce(async () => {
    throw new Error("Accessibility needed");
  });
  await clickSave();
  expect(save).not.toHaveBeenCalled();
  expect(show).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledWith("Accessibility needed");
});

afterEach(() => {
  cleanup?.();
});
test("monitor change replaces stale Home with Office and invalidates the current layout", async () => {
  matches = [{ name: "Office" }];
  displayChanged?.();
  await Bun.sleep(550);
  expect(items.map((item) => item.text)).toContain("Office");
  expect(items.map((item) => item.text)).not.toContain("Home");
  expect(onSaved).toHaveBeenCalledTimes(1);
});
