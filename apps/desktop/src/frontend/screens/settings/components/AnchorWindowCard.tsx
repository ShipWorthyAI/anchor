import type { AnchorMonitor, AnchorWindow } from "@shipworthy/anchor";
import {
  ExpandIcon,
  FolderOpenIcon,
  MoreVerticalIcon,
  SaveIcon,
  Trash2,
} from "lucide-react";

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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/frontend/components/ui/dropdown-menu";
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

export interface AnchorWindowActions {
  save: (currentWindow: AnchorWindow, anchorWindow?: AnchorWindow) => void;
  restore: (anchorWindow: AnchorWindow, currentWindow: AnchorWindow) => void;
  revealInFinder: () => Promise<void>;
  remove: (anchorWindow: AnchorWindow) => void;
}

export function AnchorWindowCard({
  comparison,
  anchorMonitors,
  currentMonitors,
  actions,
  busy,
  isSaving,
}: {
  comparison: ReturnType<typeof compareWindowLayouts>[number];
  anchorMonitors: AnchorMonitor[];
  currentMonitors?: AnchorMonitor[];
  actions?: AnchorWindowActions;
  busy: boolean;
  isSaving: boolean;
}) {
  const { window, anchorWindow, currentWindow } = comparison;
  const title = window.title || "Untitled window";
  const label = `${window.appName}: ${title}`;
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
        <CardTitle className="min-w-0 wrap-break-word">{title}</CardTitle>
        <CardDescription>{window.appName}</CardDescription>
        {actions && (
          <CardAction className="flex items-center gap-1">
            {changed && (
              <Button
                variant="outline"
                size="sm"
                aria-label={`Save ${label}`}
                disabled={busy}
                onClick={() => {
                  actions.save(currentWindow, anchorWindow);
                }}
                title="Save this window's current monitor, position, size, and state"
              >
                <SaveIcon data-icon="inline-start" />
                {isSaving ? "Saving…" : "Save"}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Restore ${label}`}
              title="Restore this window's saved layout"
              disabled={busy || !anchorWindow || !currentWindow}
              onClick={() => {
                if (anchorWindow && currentWindow) {
                  actions.restore(anchorWindow, currentWindow);
                }
              }}
            >
              <ExpandIcon />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`More options for ${label}`}
                  title="More options"
                  disabled={busy}
                >
                  <MoreVerticalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onSelect={async () => actions.revealInFinder()}
                  >
                    <FolderOpenIcon />
                    Reveal in Finder
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={!anchorWindow}
                    onSelect={() => {
                      if (anchorWindow) {
                        actions.remove(anchorWindow);
                      }
                    }}
                  >
                    <Trash2 />
                    Remove
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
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
