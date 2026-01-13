import type { LayoutAnchor } from "@shipworthy/anchor";
import { Box, Text } from "ink";
import Table from "./Table.js";

interface AnchorsListProps {
  anchors: LayoutAnchor[];
}

type AnchorsListRow = {
  Name: string;
  Date: string;
  Windows: number;
  Monitors: number;
};

function formatDate(date: Date): string {
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

function transformAnchorsToTableData(
  anchors: LayoutAnchor[]
): AnchorsListRow[] {
  return anchors.map((anchor) => ({
    Name: anchor.name,
    Date: formatDate(anchor.timestamp),
    Windows: anchor.windows.length,
    Monitors: anchor.monitors.length,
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
          ⚓ Saved Anchors:
        </Text>
      </Box>
      <Table
        data={transformAnchorsToTableData(anchors)}
        columns={["Name", "Date", "Windows", "Monitors"]}
      />
    </Box>
  );
}
