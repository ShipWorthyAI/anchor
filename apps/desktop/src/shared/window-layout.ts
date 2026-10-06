import type { AnchorMonitor, AnchorWindow } from "@shipworthy/anchor";

const windowFields: (keyof AnchorWindow)[] = [
  "x",
  "y",
  "width",
  "height",
  "monitorId",
  "isMinimized",
  "isMaximized",
  "isVisible",
];
const monitorFields: (keyof AnchorMonitor)[] = [
  "id",
  "name",
  "x",
  "y",
  "width",
  "height",
  "scaleFactor",
  "isPrimary",
];

export function sameWindowIdentity(first: AnchorWindow, second: AnchorWindow) {
  return first.appName === second.appName && first.title === second.title;
}

export function sameWindowConfig(first: AnchorWindow, second: AnchorWindow) {
  return windowFields.every((field) => first[field] === second[field]);
}

export function sameMonitorConfig(
  first: AnchorMonitor | undefined,
  second: AnchorMonitor | undefined
) {
  if (!first || !second) {
    return first === second;
  }
  return monitorFields.every((field) => first[field] === second[field]);
}

interface WindowComparison {
  key: string;
  window: AnchorWindow;
  anchorWindow?: AnchorWindow;
  currentWindow?: AnchorWindow;
}

export function compareWindowLayouts(
  saved: AnchorWindow[],
  current: AnchorWindow[]
) {
  const used = new Set<number>();
  const comparisons: WindowComparison[] = saved.map((window, savedIndex) => {
    const candidates = current
      .map((live, index) => ({ live, index }))
      .filter(
        ({ live, index }) =>
          !used.has(index) && sameWindowIdentity(window, live)
      );
    const match =
      candidates.find(({ live }) => sameWindowConfig(window, live)) ??
      candidates[0];
    if (match) {
      used.add(match.index);
    }
    return {
      key: `anchor-${savedIndex}`,
      window,
      anchorWindow: window,
      currentWindow: match?.live,
    };
  });
  for (const [index, window] of current.entries()) {
    if (!used.has(index)) {
      comparisons.push({
        key: `current-${index}`,
        window,
        currentWindow: window,
      });
    }
  }
  return comparisons;
}
