import { afterAll, afterEach, expect, spyOn, test } from "bun:test";

import { call } from "@orpc/server";
import * as core from "@shipworthy/anchor";

import { router } from "../src/backend/router";

const laptop: core.AnchorMonitor = {
  id: "1",
  name: "Laptop",
  width: 1728,
  height: 1117,
  x: 0,
  y: 0,
  scaleFactor: 2,
  isPrimary: true,
};
const office: core.AnchorMonitor = {
  ...laptop,
  id: "5",
  name: "Office display",
  width: 2560,
  height: 1440,
  x: 1728,
  y: 720,
  scaleFactor: 1,
  isPrimary: false,
};
const home: core.AnchorMonitor = {
  ...office,
  name: "Home display",
  width: 3200,
  height: 1800,
  x: -3200,
  y: -288,
  scaleFactor: 2,
};
const getAnchors = spyOn(core, "getAnchors");
const getMonitors = spyOn(core, "getMonitors");
afterAll(() => {
  getAnchors.mockRestore();
  getMonitors.mockRestore();
});
afterEach(() => {
  getAnchors.mockReset();
});

test("shared displays list every associated anchor once across monitor setups", async () => {
  getAnchors.mockResolvedValueOnce([
    new core.Anchor({ name: "Office", monitors: [laptop, office] }),
    new core.Anchor({ name: "Laptop only", monitors: [laptop] }),
    new core.Anchor({ name: "Home", monitors: [laptop, laptop, home] }),
  ]);
  // oxlint-disable-next-line unicorn/no-useless-undefined -- oRPC requires an input argument.
  const monitors = await call(router.monitors.list, undefined);
  expect(monitors).toHaveLength(3);
  expect(
    monitors.find((monitor) => monitor.name === "Laptop")?.anchorNames
  ).toEqual(["Office", "Laptop only", "Home"]);
  expect(
    monitors.find((monitor) => monitor.name === "Office display")?.anchorNames
  ).toEqual(["Office"]);
  expect(
    monitors.find((monitor) => monitor.name === "Home display")?.anchorNames
  ).toEqual(["Home"]);
});

test("same-name displays with distinct IDs or saved positions stay separate", async () => {
  getAnchors.mockResolvedValueOnce([
    new core.Anchor({ name: "Original", monitors: [laptop] }),
    new core.Anchor({
      name: "Different ID",
      monitors: [{ ...laptop, id: "2" }],
    }),
    new core.Anchor({ name: "Moved", monitors: [{ ...laptop, x: 100 }] }),
  ]);
  // oxlint-disable-next-line unicorn/no-useless-undefined -- oRPC requires an input argument.
  const monitors = await call(router.monitors.list, undefined);
  expect(monitors.map((monitor) => monitor.anchorNames)).toEqual([
    ["Original"],
    ["Different ID"],
    ["Moved"],
  ]);
});

test("no saved anchors returns no monitors", async () => {
  getAnchors.mockResolvedValueOnce([]);
  // oxlint-disable-next-line unicorn/no-useless-undefined -- oRPC requires an input argument.
  expect(await call(router.monitors.list, undefined)).toEqual([]);
});

test("office remains current after display IDs and arrangement change", async () => {
  getAnchors.mockResolvedValueOnce([
    new core.Anchor({ name: "Office", monitors: [laptop, office] }),
    new core.Anchor({ name: "Home", monitors: [laptop, home] }),
  ]);
  getMonitors.mockResolvedValueOnce([
    laptop,
    { ...office, id: "2", x: 876, y: 1117 },
  ]);
  const anchors = await call(router.anchors.list, { matchingMonitors: true });
  expect(anchors.map((anchor) => anchor.name)).toEqual(["Office"]);
  expect(anchors[0]?.isCurrent).toBe(true);
});
