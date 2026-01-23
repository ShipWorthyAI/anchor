import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/frontend/components/ui/button";
import {
  Card,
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
    mutationFn: (name: string) => client.orpc.anchors.restore({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["anchors"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (name: string) => client.orpc.anchors.remove({ name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["anchors"] });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4" />
          <div className="h-24 bg-muted rounded" />
          <div className="h-24 bg-muted rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Anchors</h1>
        <p className="text-muted-foreground">
          Manage your saved window layouts
        </p>
      </div>

      {anchors?.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No anchors saved yet. Use the tray menu to save your first anchor.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {anchors?.map((anchor) => (
            <Card key={anchor.name}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{anchor.name}</CardTitle>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => restoreMutation.mutate(anchor.name)}
                      disabled={restoreMutation.isPending}
                    >
                      <RotateCcw className="size-4 mr-1" />
                      Restore
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => removeMutation.mutate(anchor.name)}
                      disabled={removeMutation.isPending}
                    >
                      <Trash2 className="size-4 mr-1" />
                      Remove
                    </Button>
                  </div>
                </div>
                <CardDescription className="flex items-center gap-4">
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {new Date(anchor.timestamp).toLocaleString()}
                  </span>
                  <span>{anchor.monitorsCount} monitors</span>
                  <span>{anchor.windowsCount} windows</span>
                </CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
