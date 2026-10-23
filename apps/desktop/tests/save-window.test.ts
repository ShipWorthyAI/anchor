import { afterAll, beforeEach, expect, spyOn, test } from "bun:test";

import { call } from "@orpc/server";
import * as core from "@shipworthy/anchor";

import { router } from "../src/backend/router";

const monitor: core.AnchorMonitor = {
  id: "1",
  name: "Display",
  x: 0,
  y: 0,
  width: 1920,
  height: 1080,
  scaleFactor: 1,
  isPrimary: true,
};
const window: core.AnchorWindow = {
  id: "live-id",
  appName: "Example App",
  title: "Document",
  monitorId: "1",
  x: 100,
  y: 50,
  width: 800,
  height: 600,
  isMinimized: false,
  isMaximized: false,
  isVisible: true,
};
const capture = spyOn(core, "captureCurrentLayout");
const load = spyOn(core, "getAnchor");
const persist = spyOn(core.Anchor.prototype, "saveWindow");
const permission = spyOn(core, "checkPermission");
const monitors = spyOn(core, "getMonitors");
const windows = spyOn(core, "getWindows");
afterAll(() => {
  for (const spy of [capture, load, persist, permission, monitors, windows]) {
    spy.mockRestore();
  }
});
beforeEach(() => {
  capture
    .mockReset()
    .mockResolvedValue({ monitors: [monitor], windows: [window] });
  load
    .mockReset()
    .mockResolvedValue(
      new core.Anchor({ name: "Selected", monitors: [monitor], windows: [] })
    );
  persist.mockReset().mockResolvedValue();
  permission.mockReset().mockResolvedValue(true);
  monitors.mockReset().mockResolvedValue([monitor]);
  windows.mockReset().mockResolvedValue([window]);
});
async function failed(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected request to fail");
}

test("saving a window captures fresh bounds instead of trusting stale UI positions", async () => {
  await call(router.anchors.saveWindow, {
    name: "Selected",
    currentWindow: { ...window, x: 0, y: 0 },
  });
  expect(persist).toHaveBeenCalledWith(window, monitor, undefined);
});

test("saving a closed window writes nothing", async () => {
  capture.mockResolvedValueOnce({ monitors: [monitor], windows: [] });
  const error = await failed(
    call(router.anchors.saveWindow, { name: "Selected", currentWindow: window })
  );
  expect(error).toBeInstanceOf(Error);
  expect(persist).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
});

test("duplicate runtime IDs are resolved by the displayed configuration", async () => {
  capture.mockResolvedValueOnce({
    monitors: [monitor],
    windows: [window, { ...window, x: 900 }],
  });
  await call(router.anchors.saveWindow, {
    name: "Selected",
    currentWindow: { ...window, x: 900 },
  });
  expect(persist).toHaveBeenCalledWith(
    { ...window, x: 900 },
    monitor,
    undefined
  );
});

test("ambiguous same-title windows write nothing", async () => {
  capture.mockResolvedValueOnce({
    monitors: [monitor],
    windows: [window, window],
  });
  await failed(
    call(router.anchors.saveWindow, { name: "Selected", currentWindow: window })
  );
  expect(persist).not.toHaveBeenCalled();
});

test("current layout reads live monitors and windows without saving an anchor", async () => {
  // oxlint-disable-next-line unicorn/no-useless-undefined -- oRPC requires an input argument.
  expect(await call(router.windows.current, undefined)).toEqual({
    monitors: [monitor],
    windows: [window],
  });
  const [monitorsArg] = windows.mock.calls[0] ?? [];
  expect(await monitorsArg).toEqual([monitor]);
  expect(persist).not.toHaveBeenCalled();
});
