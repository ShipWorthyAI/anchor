import type { Anchor, AnchorLocation, AnchorWindow } from "@shipworthy/anchor";
import { Box, Text } from "ink";

import Table from "./Table.js";

function formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

function AnchorDetailsHeader({
  name,
  timestamp,
  location,
  children,
}: React.PropsWithChildren<{
  name: string;
  timestamp: Date;
  location?: AnchorLocation;
}>) {
  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text color="blue" bold>
          {`⚓ ${name}`}
        </Text>
        <Text dimColor>{`📅 ${formatDate(timestamp)}`}</Text>
        <Text dimColor>
          {location
            ? `Saved at ${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)} (±${Math.round(location.accuracy)} m)`
            : "Location not recorded"}
        </Text>
      </Box>

      {children}
    </Box>
  );
}

function AnchorDetailsTable({ windows }: { windows: AnchorWindow[] }) {
  const data = windows
    .sort((a, b) => {
      const appCompare = a.appName.localeCompare(b.appName);
      if (appCompare === 0) {
        return a.title.localeCompare(b.title);
      }

      return appCompare;
    })
    .map((window) => {
      const truncatedTitle =
        window.title.length > 40
          ? `${window.title.slice(0, 39)}…`
          : window.title;

      let state = "";
      if (window.isVisible) {
        if (window.isMinimized) {
          state = "Minimized";
        } else if (window.isMaximized) {
          state = "Maximized";
        }
      } else {
        state = "Hidden";
      }

      return {
        App: window.appName,
        Position: `${window.x}, ${window.y}`,
        Size: `${window.width} x ${window.height}`,
        State: state,
        Title: truncatedTitle,
      };
    });

  const hasState = data.some((window) => window.State !== "");

  return (
    <Table
      columns={
        hasState
          ? ["App", "Title", "Position", "Size", "State"]
          : ["App", "Title", "Position", "Size"]
      }
      data={data}
    />
  );
}

export function AnchorDetails({ anchor }: { anchor: Anchor }) {
  if (anchor.windows.length === 0) {
    return (
      <Box>
        <Text dimColor>No windows to display.</Text>
      </Box>
    );
  }

  // Group windows by monitor if we have monitor info
  if (anchor.monitors.length > 0) {
    const windowsByMonitor = new Map<string, AnchorWindow[]>();
    for (const window of anchor.windows) {
      const existing = windowsByMonitor.get(window.monitorId) || [];
      existing.push(window);
      windowsByMonitor.set(window.monitorId, existing);
    }

    return (
      <AnchorDetailsHeader
        name={anchor.name}
        timestamp={anchor.timestamp}
        location={anchor.location}
      >
        {anchor.monitors.map((monitor) => {
          const monitorWindows = windowsByMonitor.get(monitor.id) || [];
          const monitorLabel = monitor.isPrimary
            ? `🖥  ${monitor.name} (Primary)`
            : `🖥  ${monitor.name}`;

          return (
            <Box key={monitor.id} flexDirection="column">
              <Box marginBottom={1}>
                <Text color="blue" bold>
                  {monitorLabel}
                </Text>
                <Text dimColor>
                  {" "}
                  - {monitor.width}x{monitor.height} @ ({monitor.x}, {monitor.y}
                  )
                </Text>
              </Box>

              {monitorWindows.length === 0 ? (
                <Box marginLeft={2}>
                  <Text dimColor>No windows on this monitor.</Text>
                </Box>
              ) : (
                <Box marginLeft={2}>
                  <AnchorDetailsTable windows={monitorWindows} />
                </Box>
              )}
            </Box>
          );
        })}
      </AnchorDetailsHeader>
    );
  }

  // Simple list without monitor grouping
  return (
    <AnchorDetailsHeader
      name={anchor.name}
      timestamp={anchor.timestamp}
      location={anchor.location}
    >
      <AnchorDetailsTable windows={anchor.windows} />
    </AnchorDetailsHeader>
  );
}
