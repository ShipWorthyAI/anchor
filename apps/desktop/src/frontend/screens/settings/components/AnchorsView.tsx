import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExpandIcon, Trash2 } from "lucide-react";

import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { client, queryUtils } from "@/frontend/lib/orpc";

export function AnchorsView() {
  const queryClient = useQueryClient();

  const { data: anchors, isLoading } = useQuery(
    queryUtils.anchors.list.queryOptions()
  );

  const restoreMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.restore({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["anchors"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (name: string) => client.orpc.anchors.remove({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["anchors"] });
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
          Manage your saved window layouts
        </p>
      </div>

      {anchors?.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center">
            No anchors saved yet. Use the tray menu to save your first anchor.
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5">
          {anchors?.map((anchor) => (
            <Card key={anchor.name}>
              <CardHeader>
                <CardTitle className="text-lg">
                  {new Date(anchor.timestamp).toLocaleString()}
                </CardTitle>

                <CardDescription>{anchor.name}</CardDescription>

                <CardAction>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      restoreMutation.mutate(anchor.name);
                    }}
                    disabled={restoreMutation.isPending}
                  >
                    <ExpandIcon className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      removeMutation.mutate(anchor.name);
                    }}
                    disabled={removeMutation.isPending}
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
          ))}
        </div>
      )}
    </div>
  );
}
