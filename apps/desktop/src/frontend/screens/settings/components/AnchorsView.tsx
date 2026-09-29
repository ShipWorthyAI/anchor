import type { AnchorLocation } from "@shipworthy/anchor";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExpandIcon, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { Input } from "@/frontend/components/ui/input";
import { client, queryUtils } from "@/frontend/lib/orpc";
import { refreshTrayMenu } from "@/frontend/lib/tray";

interface AnchorSummary {
  location?: AnchorLocation;
  appsCount: number;
  monitorsCount: number;
  name: string;
  timestamp: Date;
  windowsCount: number;
}

function AnchorCard({
  anchor,
  isRemoving,
  isRenaming,
  isRestoring,
  onRemove,
  onRename,
  onRestore,
}: {
  anchor: AnchorSummary;
  isRemoving: boolean;
  isRenaming: boolean;
  isRestoring: boolean;
  onRemove: (name: string) => void;
  onRename: (name: string, newName: string) => Promise<unknown>;
  onRestore: (name: string) => void;
}) {
  const [name, setName] = useState(anchor.name);

  const commitRename = async () => {
    const next = name.trim();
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
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <Input
            aria-label="Anchor name"
            className="h-8 text-lg font-semibold"
            disabled={isRenaming}
            onBlur={() => {
              void commitRename();
            }}
            onChange={(event) => {
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
              if (event.key === "Escape") {
                setName(anchor.name);
                event.currentTarget.blur();
              }
            }}
            value={name}
          />
        </CardTitle>

        <CardDescription>
          {new Date(anchor.timestamp).toLocaleString()}
        </CardDescription>

        <CardDescription>
          {anchor.location ? (
            <Button
              variant="link"
              className="h-auto p-0"
              title={`Accuracy: approximately ${Math.round(anchor.location.accuracy)} m`}
              onClick={async () =>
                client.orpc.anchors.openLocation({ name: anchor.name })
              }
            >
              Saved at {anchor.location.latitude.toFixed(4)},{" "}
              {anchor.location.longitude.toFixed(4)} · View map
            </Button>
          ) : (
            "Location not recorded"
          )}
        </CardDescription>

        <CardAction>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              onRestore(anchor.name);
            }}
            disabled={isRestoring}
          >
            <ExpandIcon className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              onRemove(anchor.name);
            }}
            disabled={isRemoving}
          >
            <Trash2 className="size-4" />
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex items-center gap-4">
        <span>{anchor.monitorsCount} monitors</span>
        <span>{anchor.windowsCount} windows</span>
        <span>{anchor.appsCount} apps</span>
      </CardContent>
    </Card>
  );
}

export function AnchorsView() {
  const queryClient = useQueryClient();
  const listQuery = queryUtils.anchors.list.queryOptions();
  const permissionQuery = queryUtils.permissions.check.queryOptions();
  const { data: anchors, isLoading } = useQuery(listQuery);
  const { data: permission } = useQuery(permissionQuery);

  const requestPermissionMutation = useMutation({
    mutationFn: async () => client.orpc.permissions.request(),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: permissionQuery.queryKey,
      });
    },
  });

  const syncAnchors = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: listQuery.queryKey }),
      refreshTrayMenu(),
    ]);
  };

  const restoreMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.restore({ name }),
    onSuccess: () => {
      void syncAnchors();
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.remove({ name }),
    onMutate: async (name) => {
      await queryClient.cancelQueries({ queryKey: listQuery.queryKey });
      const previous = queryClient.getQueryData<AnchorSummary[]>(
        listQuery.queryKey
      );
      queryClient.setQueryData<AnchorSummary[]>(listQuery.queryKey, (current) =>
        current?.filter((anchor) => anchor.name !== name)
      );
      return { previous };
    },
    onError: (_error, _name, context) => {
      if (context?.previous) {
        queryClient.setQueryData(listQuery.queryKey, context.previous);
      }
    },
    onSettled: () => {
      void syncAnchors();
    },
  });

  const renameMutation = useMutation({
    mutationFn: async ({ name, newName }: { name: string; newName: string }) =>
      client.orpc.anchors.rename({ name, newName }),
    onMutate: async ({ name, newName }) => {
      await queryClient.cancelQueries({ queryKey: listQuery.queryKey });
      const previous = queryClient.getQueryData<AnchorSummary[]>(
        listQuery.queryKey
      );
      queryClient.setQueryData<AnchorSummary[]>(listQuery.queryKey, (current) =>
        current?.map((anchor) =>
          anchor.name === name ? { ...anchor, name: newName } : anchor
        )
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(listQuery.queryKey, context.previous);
      }
    },
    onSettled: () => {
      void syncAnchors();
    },
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="bg-muted h-8 w-1/4 rounded" />
          <div className="bg-muted h-24 rounded" />
          <div className="bg-muted h-24 rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Anchors</h1>
        <p className="text-muted-foreground">
          Manage your saved window layouts. Edit an anchor&apos;s name to rename
          it.
        </p>
      </div>

      {permission && !permission.granted && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Accessibility needed</CardTitle>
            <CardDescription>
              Anchor can see your displays, but macOS is blocking window access.
              Enable Anchor in System Settings &gt; Privacy &amp; Security &gt;
              Accessibility, then save again.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => {
                requestPermissionMutation.mutate();
              }}
              disabled={requestPermissionMutation.isPending}
            >
              Open Accessibility Settings
            </Button>
          </CardContent>
        </Card>
      )}

      {anchors?.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center">
            No anchors saved yet. Use the tray menu to save your first anchor.
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5">
          {anchors?.map((anchor) => (
            <AnchorCard
              key={anchor.name}
              anchor={anchor}
              isRemoving={removeMutation.isPending}
              isRenaming={renameMutation.isPending}
              isRestoring={restoreMutation.isPending}
              onRemove={(name) => {
                removeMutation.mutate(name);
              }}
              onRename={async (name, newName) =>
                renameMutation.mutateAsync({ name, newName })
              }
              onRestore={(name) => {
                restoreMutation.mutate(name);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
