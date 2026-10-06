import { afterAll, beforeEach, expect, mock, spyOn, test } from "bun:test";

import { call } from "@orpc/server";
import * as core from "@shipworthy/anchor";

const originalCore = { ...core };

const layout = {
  monitors: [
    {
      id: "1",
      name: "Laptop",
      width: 1728,
      height: 1117,
      x: 0,
      y: 0,
      scaleFactor: 2,
      isPrimary: true,
    },
  ],
  windows: [
    {
      id: "1",
      appName: "Arc",
      title: "Project",
      x: 0,
      y: 0,
      width: 800,
      height: 600,
      monitorId: "1",
      isMinimized: false,
      isMaximized: false,
      isVisible: true,
    },
  ],
};
const capture = mock(async () => layout);
const getAnchors = mock(async () => [] as core.Anchor[]);
const save = spyOn(core.Anchor.prototype, "save").mockImplementation(
  async () => {}
);
mock.module("@shipworthy/anchor", () => ({
  ...originalCore,
  captureCurrentLayout: capture,
  getAnchors,
}));
const { router } = await import("../src/backend/router");
afterAll(() => {
  save.mockRestore();
  mock.module("@shipworthy/anchor", () => originalCore);
});
beforeEach(() => {
  capture.mockClear();
  save.mockClear();
  getAnchors.mockReset();
  getAnchors.mockImplementation(async () => []);
});
async function getFailure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("Expected call to fail");
}

test("preview captures the layout without writing an anchor", async () => {
  // oxlint-disable-next-line unicorn/no-useless-undefined -- oRPC requires an input argument.
  const preview = await call(router.anchors.preview, undefined);
  expect(preview.monitors).toEqual(layout.monitors);
  expect(preview.windows).toEqual(layout.windows);
  expect(save).not.toHaveBeenCalled();
});
test("creating saves the preview with the provided trimmed name without recapturing", async () => {
  const created = await call(router.anchors.create, {
    ...layout,
    name: "  Work Desk  ",
  });
  expect(created.name).toBe("Work Desk");
  expect(created.windows).toEqual(layout.windows);
  expect(save).toHaveBeenCalledTimes(1);
  expect(capture).not.toHaveBeenCalled();
});
test("a colliding normalized name does not overwrite the saved anchor", async () => {
  getAnchors.mockImplementation(async () => [
    new core.Anchor({ ...layout, name: "Work Desk" }),
  ]);
  const error = await getFailure(
    call(router.anchors.create, { ...layout, name: "work desk!" })
  );
  expect(error instanceof Error ? error.message : "").toContain(
    "already exists"
  );
  expect(save).not.toHaveBeenCalled();
});
test.each(["  ", "!!!"])(
  "invalid name %j cannot create an anchor",
  async (name) => {
    const error = await getFailure(
      call(router.anchors.create, { ...layout, name })
    );
    expect(error).toBeInstanceOf(Error);
    expect(save).not.toHaveBeenCalled();
  }
);
