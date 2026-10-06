import type { AnchorConfig } from "@shipworthy/anchor";
import { createContext, useContext, useMemo, useState } from "react";

export type ScreenView = "anchors" | "monitors" | "apps" | "windows";

export type ScreenViewState =
  | AnchorsViewState
  | MonitorsViewState
  | WindowsViewState;

export interface AnchorsViewState {
  view: "anchors";
  state?: { anchorName?: string; appName?: never; newAnchor?: AnchorConfig };
}
export interface MonitorsViewState {
  view: "monitors";
  state?: undefined;
}
export interface WindowsViewState {
  view: "windows";
  state?: {
    anchorName?: never;
    newAnchor?: never;
    appName?: string;
  };
}

interface ScreenViewContextValue {
  view: ScreenView;
  state: ScreenViewState["state"];
  setActiveView: (view: ScreenViewState) => void;
}

const ScreenViewContext = createContext<ScreenViewContextValue | null>(null);

export function ScreenViewProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeView, setActiveView] = useState<ScreenViewState>({
    view: "anchors",
  });
  const value = useMemo(
    () => ({ setActiveView, state: activeView.state, view: activeView.view }),
    [activeView]
  );

  return (
    <ScreenViewContext.Provider value={value}>
      {children}
    </ScreenViewContext.Provider>
  );
}

export function useScreenView() {
  const context = useContext(ScreenViewContext);
  if (!context) {
    throw new Error("useScreenView must be used within ScreenViewProvider");
  }
  return context;
}
