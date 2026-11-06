import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Monitor } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/frontend/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import { queryUtils } from "@/frontend/lib/orpc";
import { useScreenView } from "@/frontend/providers/screen";

import { AnchorCard } from "./AnchorCard";
import { useAnchorActions } from "./AnchorsView";

export function MonitorsView() {
  const { setActiveView } = useScreenView();
  const {
    restoreMutation,
    saveMutation,
    archiveMutation,
    renameMutation,
    busy,
  } = useAnchorActions();
  const {
    data: monitors,
    isLoading,
    error,
  } = useQuery({
    ...queryUtils.monitors.list.queryOptions(),
    refetchInterval: 10_000,
  });
  const {
    data: anchors,
    isLoading: anchorsLoading,
    error: anchorsError,
  } = useQuery({
    ...queryUtils.anchors.list.queryOptions(),
    refetchInterval: 10_000,
  });

  if (isLoading || anchorsLoading) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <Skeleton className="h-8 w-1/4" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Monitors</h1>
        <p className="text-muted-foreground">Displays saved in your anchors</p>
      </div>

      {(error || anchorsError) && (
        <Alert variant="destructive">
          <AlertTitle>Unable to load monitors</AlertTitle>
          <AlertDescription>
            {error?.message || anchorsError?.message}
          </AlertDescription>
        </Alert>
      )}
      {!error &&
        !anchorsError &&
        (monitors?.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground py-8 text-center">
              No monitors saved in your anchors.
            </CardContent>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {monitors?.map((monitor) => {
              const associatedAnchors = anchors?.filter((anchor) =>
                monitor.anchorNames.includes(anchor.name)
              );
              return (
                <Card
                  key={`${monitor.id}-${monitor.width}-${monitor.height}-${monitor.x}-${monitor.y}`}
                  className="py-0"
                >
                  <details className="group">
                    <summary
                      aria-label={`${monitor.name || "Unknown Monitor"}, ${monitor.anchorNames.length} ${monitor.anchorNames.length === 1 ? "anchor" : "anchors"}`}
                      className="focus-visible:ring-ring cursor-pointer list-none rounded-xl focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden"
                    >
                      <div className="flex flex-col gap-3.5 py-3.5">
                        <CardHeader>
                          <div className="flex items-center gap-3">
                            <Monitor
                              aria-hidden="true"
                              className="text-muted-foreground size-5 shrink-0"
                            />
                            <div className="flex-1">
                              <CardTitle>
                                {monitor.name || "Unknown Monitor"}
                              </CardTitle>
                              <CardDescription>
                                {monitor.width} × {monitor.height}
                                {monitor.scaleFactor &&
                                  monitor.scaleFactor !== 1 && (
                                    <span> @ {monitor.scaleFactor}x</span>
                                  )}
                              </CardDescription>
                            </div>
                            <ChevronRight
                              aria-hidden="true"
                              className="text-muted-foreground size-4 shrink-0 group-open:rotate-90"
                            />
                          </div>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                              <span className="text-muted-foreground">
                                Position:
                              </span>
                              <span className="ml-2">
                                ({monitor.x}, {monitor.y})
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">
                                Size:
                              </span>
                              <span className="ml-2">
                                {monitor.width} × {monitor.height}
                              </span>
                            </div>
                            {monitor.scaleFactor && (
                              <div>
                                <span className="text-muted-foreground">
                                  Scale Factor:
                                </span>
                                <span className="ml-2">
                                  {monitor.scaleFactor}x
                                </span>
                              </div>
                            )}
                            <div>
                              {monitor.anchorNames.length}{" "}
                              {monitor.anchorNames.length === 1
                                ? "anchor"
                                : "anchors"}
                            </div>
                          </div>
                        </CardContent>
                      </div>
                    </summary>
                    <CardContent className="flex flex-col gap-3 pb-3.5">
                      {associatedAnchors?.map((anchor) => (
                        <AnchorCard
                          key={anchor.name}
                          anchor={anchor}
                          busy={busy}
                          isSaving={
                            saveMutation.isPending &&
                            saveMutation.variables === anchor.name
                          }
                          onOpen={() => {
                            setActiveView({
                              view: "anchors",
                              state: { anchorName: anchor.name },
                            });
                          }}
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
                    </CardContent>
                  </details>
                </Card>
              );
            })}
          </div>
        ))}
    </div>
  );
}
