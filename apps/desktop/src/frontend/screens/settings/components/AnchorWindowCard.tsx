import type { AnchorMonitor, AnchorWindow } from "@shipworthy/anchor";
import { SaveIcon } from "lucide-react";

import { Badge } from "@/frontend/components/ui/badge";
import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import type { compareWindowLayouts } from "@/shared/window-layout";
import { sameMonitorConfig, sameWindowConfig } from "@/shared/window-layout";

function MonitorCells({
  label,
  window,
  monitors,
  missing,
}: {
  label: string;
  window?: AnchorWindow;
  monitors: AnchorMonitor[];
  missing: string;
}) {
  return (
    <>
      <div className="min-w-0">
        <dt className="text-muted-foreground">{label} Monitor</dt>
        <dd className="flex flex-wrap items-center gap-2">
          <span>
            {window
              ? monitors.find((monitor) => monitor.id === window.monitorId)
                  ?.name || "Unknown monitor"
              : missing}
          </span>
          {window?.isMinimized && <Badge variant="secondary">Minimized</Badge>}
          {window?.isMaximized && <Badge variant="secondary">Maximized</Badge>}
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-muted-foreground">Position</dt>
        <dd>{window ? `(${window.x}, ${window.y})` : "—"}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-muted-foreground">Size</dt>
        <dd>{window ? `${window.width} × ${window.height}` : "—"}</dd>
      </div>
    </>
  );
}

export function AnchorWindowCard({
  comparison,
  anchorMonitors,
  currentMonitors,
  onSave,
  busy,
  isSaving,
}: {
  comparison: ReturnType<typeof compareWindowLayouts>[number];
  anchorMonitors: AnchorMonitor[];
  currentMonitors?: AnchorMonitor[];
  onSave?: (currentWindow: AnchorWindow, anchorWindow?: AnchorWindow) => void;
  busy: boolean;
  isSaving: boolean;
}) {
  const { window, anchorWindow, currentWindow } = comparison;
  const savedMonitor = anchorMonitors.find(
    (monitor) => monitor.id === anchorWindow?.monitorId
  );
  const currentMonitor = currentMonitors?.find(
    (monitor) => monitor.id === currentWindow?.monitorId
  );
  const changed =
    currentWindow &&
    (!anchorWindow ||
      !sameWindowConfig(anchorWindow, currentWindow) ||
      !sameMonitorConfig(savedMonitor, currentMonitor));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{window.title || "Untitled window"}</CardTitle>
        <CardDescription>{window.appName}</CardDescription>
        {changed && onSave && (
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Save ${window.appName}: ${window.title || "Untitled window"}`}
              disabled={busy}
              onClick={() => {
                onSave(currentWindow, anchorWindow);
              }}
              title="Save this window's current monitor, position, size, and state"
            >
              <SaveIcon data-icon="inline-start" />
              {isSaving ? "Saving…" : "Save"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
          <MonitorCells
            label="Anchor"
            window={anchorWindow}
            monitors={anchorMonitors}
            missing="Not saved"
          />
          {currentMonitors && (
            <MonitorCells
              label="Current"
              window={currentWindow}
              monitors={currentMonitors}
              missing="Not open"
            />
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
