/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { getCurrentWindow, type Theme } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initTray } from "./lib/tray";

await initTray();

const currentTheme = await getCurrentWindow().theme();
updateTheme(currentTheme);

function updateTheme(theme: Theme | null) {
  if (theme === "dark") {
    document.body.classList.add("dark");
  } else {
    document.body.classList.remove("dark");
  }
}

await getCurrentWindow().onThemeChanged(({ payload: theme }) => {
  updateTheme(theme);
});

const elem = document.getElementById("root")!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.hot) {
  // With hot module reloading, `import.meta.hot.data` is persisted.
  import.meta.hot.data.root ??= createRoot(elem);
  import.meta.hot.data.root.render(app);
} else {
  // The hot module reloading API is not available in production.
  createRoot(elem).render(app);
}
