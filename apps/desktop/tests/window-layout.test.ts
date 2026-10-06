import { expect, test } from "bun:test";

import type { AnchorWindow } from "@shipworthy/anchor";

import {
  compareWindowLayouts,
  sameWindowConfig,
} from "../src/shared/window-layout";

const saved: AnchorWindow = {
  id: "old-process",
  appName: "Example App",
  title: "Saved",
  monitorId: "1",
  x: 100,
  y: 50,
  width: 800,
  height: 600,
  isVisible: true,
  isMinimized: false,
  isMaximized: false,
};

test("pairs exact app and title across changed process IDs and positions", () => {
  const current = { ...saved, id: "new-process", x: 300 };
  const rows = compareWindowLayouts([saved], [current]);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.anchorWindow).toEqual(saved);
  expect(rows[0]?.currentWindow).toEqual(current);
  expect(sameWindowConfig(saved, current)).toBe(false);
  expect(sameWindowConfig(saved, { ...saved, id: "new-process" })).toBe(true);
});

test("retains closed saved windows and adds unlisted current windows", () => {
  const current = { ...saved, id: "new", title: "New title" };
  const rows = compareWindowLayouts([saved], [current]);
  expect(rows).toHaveLength(2);
  expect(rows[0]?.currentWindow).toBeUndefined();
  expect(rows[1]?.anchorWindow).toBeUndefined();
  expect(rows[1]?.currentWindow).toEqual(current);
});

test("does not pair equal titles from different apps", () => {
  expect(
    compareWindowLayouts([saved], [{ ...saved, appName: "Other App" }])
  ).toHaveLength(2);
});

test("pairs same-title windows by existing bounds without reusing a current window", () => {
  const second = { ...saved, id: "other", x: 500 };
  const current = [
    { ...second, id: "new-second" },
    { ...saved, id: "new-first" },
  ];
  const rows = compareWindowLayouts([saved, second], current);
  expect(rows).toHaveLength(2);
  expect(rows[0]?.currentWindow?.x).toBe(100);
  expect(rows[1]?.currentWindow?.x).toBe(500);
});
