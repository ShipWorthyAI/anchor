import type { LayoutAnchor, WindowAnchor } from "@shipworthy/anchor";
import { Box, Text } from "ink";
import Table from "./Table.js";

interface AnchorDetailsProps {
  anchor: LayoutAnchor;
}

type AnchorDetailsRow = {
  App: string;
  Title: string;
  Position: string;
  Size: string;
};

function transformWindowsToTableData(
  windows: WindowAnchor[]
): AnchorDetailsRow[] {
  return windows.map((window) => {
    const truncatedTitle =
      window.title.length > 40
        ? `${window.title.slice(0, 39)}…`
        : `${window.title}`;

    return {
      App: `${window.appName}`,
      Title: truncatedTitle,
      Position: `${window.x}, ${window.y}`,
      Size: `${window.width} x ${window.height}`,
    };
  });
}

function formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

function AnchorDetailsHeader({
  name,
  timestamp,
  children,
}: React.PropsWithChildren<{ name: string; timestamp: Date }>) {
  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text color="blue" bold>
          {`⚓ ${name}`}
        </Text>
        <Text dimColor>{`📅 ${formatDate(timestamp)}`}</Text>
      </Box>

      {children}
    </Box>
  );
}

export function AnchorDetails({ anchor }: AnchorDetailsProps) {
  if (anchor.windows.length === 0) {
    return (
      <Box>
        <Text dimColor>No windows to display.</Text>
      </Box>
    );
  }

  // Group windows by monitor if we have monitor info
  if (anchor.monitors.length > 0) {
    const windowsByMonitor = new Map<string, WindowAnchor[]>();
    for (const window of anchor.windows) {
      const existing = windowsByMonitor.get(window.monitorId) || [];
      existing.push(window);
      windowsByMonitor.set(window.monitorId, existing);
    }

    return (
      <AnchorDetailsHeader name={anchor.name} timestamp={anchor.timestamp}>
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
                  <Table
                    data={transformWindowsToTableData(monitorWindows)}
                    columns={["App", "Title", "Position", "Size"]}
                  />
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
    <AnchorDetailsHeader name={anchor.name} timestamp={anchor.timestamp}>
      <Table
        data={transformWindowsToTableData(anchor.windows)}
        columns={["App", "Title", "Position", "Size"]}
      />
    </AnchorDetailsHeader>
  );
}
