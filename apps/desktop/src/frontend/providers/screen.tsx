import { createContext, useContext, useMemo, useState } from "react";

export type ScreenView = "anchors" | "monitors" | "apps" | "windows";

export type ScreenViewState =
  | AnchorsViewState
  | MonitorsViewState
  | WindowsViewState;

export type AnchorsViewState = {
  view: "anchors";
  state?: undefined;
};
export type MonitorsViewState = {
  view: "monitors";
  state?: undefined;
};
export type WindowsViewState = {
  view: "windows";
  state?: {
    appName?: string;
  };
};

type ScreenViewContextValue = {
  view: ScreenView;
  state: ScreenViewState["state"];
  setActiveView: (view: ScreenViewState) => void;
};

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
    () => ({ view: activeView.view, state: activeView.state, setActiveView }),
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
