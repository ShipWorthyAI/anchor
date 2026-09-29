import type { Anchor } from "@shipworthy/anchor";
import { Box, Text } from "ink";

import Table from "./Table.js";

interface AnchorsListProps {
  anchors: Anchor[];
}

interface AnchorsListRow {
  [key: string]: string | number;
  Name: string;
  Date: string;
  Windows: number;
  Monitors: number;
  Location: string;
}

function formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

function transformAnchorsToTableData(anchors: Anchor[]): AnchorsListRow[] {
  return anchors.map((anchor) => ({
    Location: anchor.location
      ? `${anchor.location.latitude.toFixed(4)}, ${anchor.location.longitude.toFixed(4)}`
      : "Not recorded",
    Date: formatDate(anchor.timestamp),
    Monitors: anchor.monitors.length,
    Name: anchor.name,
    Windows: anchor.windows.length,
  }));
}

export function AnchorsList({ anchors }: AnchorsListProps) {
  if (anchors.length === 0) {
    return (
      <Box>
        <Text dimColor>No saved anchors found.</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Box marginBottom={1}>
        <Text color="cyan" bold>
          ⚓ Anchors:
        </Text>
      </Box>
      <Table
        data={transformAnchorsToTableData(anchors)}
        columns={["Name", "Date", "Location", "Windows", "Monitors"]}
      />
    </Box>
  );
}
