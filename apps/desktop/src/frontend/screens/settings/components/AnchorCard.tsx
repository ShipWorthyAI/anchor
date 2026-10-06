import { useQueryClient } from "@tanstack/react-query";
import { ExpandIcon, SaveIcon, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/frontend/components/ui/alert-dialog";
import { Badge } from "@/frontend/components/ui/badge";
import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { Input } from "@/frontend/components/ui/input";
import { client, queryUtils } from "@/frontend/lib/orpc";

export function AnchorCard({
  anchor,
  busy,
  isSaving,
  onOpen,
  onRemove,
  onRename,
  onRestore,
  onSave,
}: {
  anchor: Awaited<ReturnType<typeof client.orpc.anchors.list>>[number];
  busy: boolean;
  isSaving: boolean;
  onOpen?: () => void;
  onRemove: (name: string) => void;
  onRename: (name: string, newName: string) => Promise<unknown>;
  onRestore: (name: string) => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(anchor.name);
  const savedAt = new Date(anchor.timestamp);
  const queryClient = useQueryClient();
  const anchors = queryClient.getQueryData(
    queryUtils.anchors.list.queryOptions().queryKey
  );
  const showSave =
    anchor.isCurrent || !anchors?.some((saved) => saved.isCurrent);

  const commitRename = async (value: string) => {
    const next = value.trim();
    if (!next || next === anchor.name) {
      setName(anchor.name);
      return;
    }
    try {
      await onRename(anchor.name, next);
    } catch {
      setName(anchor.name);
    }
  };

  return (
    <Card className="relative">
      {onOpen && (
        <Button
          variant="ghost"
          className="absolute inset-0 size-full rounded-xl"
          aria-label={`View ${anchor.name} layout`}
          onClick={onOpen}
        />
      )}
      <CardHeader className="pointer-events-none relative">
        <CardTitle className="flex items-center gap-3">
          <Input
            aria-label="Anchor name"
            className="pointer-events-auto h-8 min-w-0"
            disabled={busy}
            onBlur={(event) => {
              void commitRename(event.currentTarget.value);
            }}
            onChange={(event) => {
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
              if (event.key === "Escape") {
                event.currentTarget.value = anchor.name;
                setName(anchor.name);
                event.currentTarget.blur();
              }
            }}
            value={name}
          />
          {anchor.isCurrent && <Badge>Current</Badge>}
        </CardTitle>
        {anchor.location && (
          <CardDescription>
            <Button
              variant="link"
              className="pointer-events-auto h-auto p-0"
              title={`Accuracy: approximately ${Math.round(anchor.location.accuracy)} m`}
              onClick={async () =>
                client.orpc.anchors.openLocation({ name: anchor.name })
              }
            >
              Saved at {anchor.location.latitude.toFixed(4)},{" "}
              {anchor.location.longitude.toFixed(4)} · View map
            </Button>
          </CardDescription>
        )}
        <CardAction className="pointer-events-auto flex items-center gap-1">
          {showSave && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                onSave(anchor.name);
              }}
              title="Save current windows and monitors to this anchor"
            >
              <SaveIcon data-icon="inline-start" />
              {isSaving ? "Saving…" : "Save"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Restore ${anchor.name}`}
            title="Restore layout"
            disabled={busy}
            onClick={() => {
              onRestore(anchor.name);
            }}
          >
            <ExpandIcon />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${anchor.name}`}
                title="Delete anchor"
                disabled={busy}
              >
                <Trash2 />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {anchor.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete the saved anchor. This action
                  cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    onRemove(anchor.name);
                  }}
                  disabled={busy}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardAction>
      </CardHeader>
      <CardFooter className="pointer-events-none relative flex-wrap items-baseline gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            {anchor.monitorsCount}{" "}
            {anchor.monitorsCount === 1 ? "monitor" : "monitors"}
          </span>
          <span>
            {anchor.appsCount} {anchor.appsCount === 1 ? "app" : "apps"}
          </span>
          <span>
            {anchor.windowsCount}{" "}
            {anchor.windowsCount === 1 ? "window" : "windows"}
          </span>
        </div>
        <time
          className="text-muted-foreground ml-auto text-right text-sm"
          dateTime={savedAt.toISOString()}
        >
          Last saved {savedAt.toLocaleString()}
        </time>
      </CardFooter>
    </Card>
  );
}
