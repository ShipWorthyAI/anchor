import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ScreenViewProvider } from "./providers/screen";
import { SettingsScreen } from "./screens/settings/screen";
import "./styles/globals.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {},
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ScreenViewProvider>
        <SettingsScreen />
      </ScreenViewProvider>
    </QueryClientProvider>
  );
}
