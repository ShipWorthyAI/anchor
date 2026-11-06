import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/frontend/components/ui/alert";
import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import { client, queryUtils } from "@/frontend/lib/orpc";
import { refreshTrayMenu } from "@/frontend/lib/tray";
import { useScreenView } from "@/frontend/providers/screen";

import { AnchorCard } from "./AnchorCard";
import { AnchorLayoutDetails } from "./AnchorLayoutDetails";
import { NewAnchorDialog } from "./NewAnchorDialog";

function showError(error: Error) {
  toast.error(error.message);
}

export function useAnchorActions() {
  const { state, setActiveView } = useScreenView();
  const anchorName = state?.anchorName;
  const queryClient = useQueryClient();
  const permissionQuery = queryUtils.permissions.check.queryOptions();
  const syncAnchors = async () => {
    await queryClient.invalidateQueries();
    await refreshTrayMenu();
  };
  const requestPermissionMutation = useMutation({
    mutationFn: async () => client.orpc.permissions.request(),
    onError: showError,
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: permissionQuery.queryKey,
      });
    },
  });
  const restoreMutation = useMutation({
    mutationFn: async (
      input: Parameters<typeof client.orpc.anchors.restore>[0]
    ) => client.orpc.anchors.restore(input),
    onError: showError,
    onSuccess: async (anchor, { window }) => {
      if (window) {
        const title = window.anchorWindow.title || "window";
        if (anchor.adjustedWindows.length) {
          toast.warning(`Restored ${title} at a size allowed by its app.`);
        } else {
          toast.success(`Restored ${title}.`);
        }
        return;
      }
      if (anchor.adjustedWindows.length) {
        toast.warning(
          `Restored ${anchor.name}. ${anchor.adjustedWindows.length} window(s) kept sizes allowed by their apps.`
        );
      } else {
        toast.success(`Restored ${anchor.name}.`);
      }
    },
    onSettled: syncAnchors,
  });
  const saveMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.save({ name }),
    onError: showError,
    onSuccess: async (anchor) => {
      toast.success(`Saved current layout to ${anchor.name}.`);
      await syncAnchors();
    },
  });
  const archiveMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.archive({ name }),
    onError: showError,
    onSuccess: async (_result, name) => {
      if (anchorName === name) {
        setActiveView({ view: "anchors" });
      }
      toast.success(`Moved ${name} to Trash.`);
      await syncAnchors();
    },
  });
  const renameMutation = useMutation({
    mutationFn: async ({ name, newName }: { name: string; newName: string }) =>
      client.orpc.anchors.rename({ name, newName }),
    onError: showError,
    onSuccess: async (anchor, { name }) => {
      if (anchorName === name) {
        setActiveView({ view: "anchors", state: { anchorName: anchor.name } });
      }
      toast.success(`Renamed ${name} to ${anchor.name}.`);
      await syncAnchors();
    },
  });
  const saveWindowMutation = useMutation({
    mutationFn: async (
      input: Parameters<typeof client.orpc.anchors.saveWindow>[0]
    ) => client.orpc.anchors.saveWindow(input),
    onError: showError,
    onSuccess: async (anchor, input) => {
      toast.success(
        `Saved ${input.currentWindow.title || "window"} to ${anchor.name}.`
      );
      await syncAnchors();
    },
  });
  const removeWindowMutation = useMutation({
    mutationFn: async (
      input: Parameters<typeof client.orpc.anchors.removeWindow>[0]
    ) => client.orpc.anchors.removeWindow(input),
    onError: showError,
    onSuccess: async (anchor, { anchorWindow }) => {
      toast.success(
        `Removed ${anchorWindow.title || "window"} from ${anchor.name}.`
      );
      await syncAnchors();
    },
  });
  const busy =
    restoreMutation.isPending ||
    saveMutation.isPending ||
    archiveMutation.isPending ||
    renameMutation.isPending ||
    saveWindowMutation.isPending ||
    removeWindowMutation.isPending;
  return {
    requestPermissionMutation,
    restoreMutation,
    saveMutation,
    archiveMutation,
    renameMutation,
    saveWindowMutation,
    removeWindowMutation,
    busy,
  };
}

export function AnchorsView() {
  const { state, setActiveView } = useScreenView();
  const anchorName = state?.anchorName;
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (anchorName) {
      containerRef.current?.scrollIntoView({ block: "start" });
    }
  }, [anchorName]);
  const {
    requestPermissionMutation,
    restoreMutation,
    saveMutation,
    archiveMutation,
    renameMutation,
    saveWindowMutation,
    removeWindowMutation,
    busy,
  } = useAnchorActions();
  const {
    data: anchors,
    isLoading,
    error: listError,
  } = useQuery({
    ...queryUtils.anchors.list.queryOptions(),
    refetchInterval: 10_000,
  });
  const permissionQuery = queryUtils.permissions.check.queryOptions();
  const { data: permission } = useQuery(permissionQuery);

  const error = listError?.message;
  const visibleAnchors = anchorName
    ? anchors?.filter((anchor) => anchor.name === anchorName)
    : anchors;

  return (
    <div ref={containerRef} className="flex flex-col gap-6 p-6">
      {anchorName ? (
        <Button
          variant="ghost"
          className="w-fit"
          onClick={() => {
            containerRef.current?.scrollIntoView({ block: "start" });
            setActiveView({ view: "anchors" });
          }}
        >
          <ArrowLeft data-icon="inline-start" />
          Back to anchors
        </Button>
      ) : (
        <div>
          <h1 className="text-2xl font-bold">Anchors</h1>
          <p className="text-muted-foreground">
            Manage your saved window layouts. Select an anchor to view it, or
            edit its name to rename it.
          </p>
        </div>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Unable to complete action</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {permission && !permission.granted && (
        <Card>
          <CardHeader>
            <CardTitle>Accessibility needed</CardTitle>
            <CardDescription>
              Enable Anchor in System Settings &gt; Privacy &amp; Security &gt;
              Accessibility to save or restore windows.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              disabled={requestPermissionMutation.isPending}
              onClick={() => {
                requestPermissionMutation.mutate();
              }}
            >
              Open Accessibility Settings
            </Button>
          </CardContent>
        </Card>
      )}
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="flex flex-col gap-3.5">
          {visibleAnchors?.map((anchor) => (
            <AnchorCard
              key={anchor.name}
              anchor={anchor}
              busy={busy}
              isSaving={
                saveMutation.isPending && saveMutation.variables === anchor.name
              }
              onOpen={
                anchorName
                  ? undefined
                  : () => {
                      setActiveView({
                        view: "anchors",
                        state: { anchorName: anchor.name },
                      });
                    }
              }
              onArchive={(name) => {
                archiveMutation.mutate(name);
              }}
              onRename={async (name, newName) =>
                renameMutation.mutateAsync({ name, newName })
              }
              onRestore={(name) => {
                restoreMutation.mutate({ name });
              }}
              onSave={(name) => {
                saveMutation.mutate(name);
              }}
            />
          ))}
          {anchors?.length === 0 && (
            <p className="text-muted-foreground">
              No anchors saved yet. Use the tray menu to save your first anchor.
            </p>
          )}
        </div>
      )}
      {anchorName && (
        <AnchorLayoutDetails
          name={anchorName}
          busy={busy}
          savingWindowId={
            saveWindowMutation.isPending
              ? saveWindowMutation.variables?.currentWindow.id
              : undefined
          }
          actions={{
            save: (currentWindow, anchorWindow) => {
              saveWindowMutation.mutate({
                name: anchorName,
                currentWindow,
                anchorWindow,
              });
            },
            restore: (anchorWindow, currentWindow) => {
              restoreMutation.mutate({
                name: anchorName,
                window: { anchorWindow, currentWindow },
              });
            },
            remove: (anchorWindow) => {
              removeWindowMutation.mutate({ name: anchorName, anchorWindow });
            },
          }}
        />
      )}
      {state?.newAnchor && (
        <NewAnchorDialog
          layout={state.newAnchor}
          onClose={() => {
            setActiveView({ view: "anchors" });
          }}
        />
      )}
    </div>
  );
}
