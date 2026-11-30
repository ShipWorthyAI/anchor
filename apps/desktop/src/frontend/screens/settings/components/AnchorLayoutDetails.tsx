import type { AnchorConfig } from "@shipworthy/anchor";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useId } from "react";

import {
  Alert,
  AlertTitle,
  AlertDescription,
} from "@/frontend/components/ui/alert";
import { Badge } from "@/frontend/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { Skeleton } from "@/frontend/components/ui/skeleton";
import type { client } from "@/frontend/lib/orpc";
import { queryUtils, revealAnchorInFinder } from "@/frontend/lib/orpc";
import { compareWindowLayouts } from "@/shared/window-layout";

import { AnchorWindowCard } from "./AnchorWindowCard";
import type { AnchorWindowActions } from "./AnchorWindowCard";

export function LayoutContents({
  anchor,
  currentLayout,
  actions,
  busy = false,
  savingWindowId,
}: {
  anchor: AnchorConfig;
  currentLayout?: Awaited<ReturnType<typeof client.orpc.windows.current>>;
  actions?: AnchorWindowActions;
  busy?: boolean;
  savingWindowId?: string;
}) {
  const id = useId();
  const apps = Object.entries(
    Object.groupBy(
      compareWindowLayouts(anchor.windows, currentLayout?.windows ?? []),
      (comparison) => comparison.window.appName
    )
  ).sort(([a], [b]) => a.localeCompare(b));
  return (
    <div className="flex flex-col gap-6">
      <section
        className="flex flex-col gap-3"
        aria-labelledby={`${id}-monitors`}
      >
        <h2 id={`${id}-monitors`} className="text-lg font-semibold">
          Monitors
        </h2>
        {anchor.monitors.length === 0 && (
          <p className="text-muted-foreground">
            No monitors saved in this layout.
          </p>
        )}
        {anchor.monitors.map((monitor) => {
          const windows = anchor.windows.filter(
            (window) => window.monitorId === monitor.id
          );
          const appsCount = new Set(windows.map((window) => window.appName))
            .size;
          return (
            <Card key={monitor.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-3">
                  {monitor.name || "Unknown monitor"}
                  {monitor.isPrimary && (
                    <Badge variant="secondary">Primary</Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  {monitor.width} × {monitor.height} · {monitor.scaleFactor}x
                  scale
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-4 text-sm">
                <span>
                  Position: ({monitor.x}, {monitor.y})
                </span>
                <span>
                  {appsCount} {appsCount === 1 ? "app" : "apps"}
                </span>
                <span>
                  {windows.length} {windows.length === 1 ? "window" : "windows"}
                </span>
              </CardContent>
            </Card>
          );
        })}
      </section>
      <section className="flex flex-col gap-3" aria-labelledby={`${id}-apps`}>
        <h2 id={`${id}-apps`} className="text-lg font-semibold">
          Apps
        </h2>
        {apps.length === 0 && (
          <p className="text-muted-foreground">No apps saved in this layout.</p>
        )}
        {apps.map(([name, windows]) => (
          <Card key={name} className="py-0">
            <details className="group">
              <summary className="focus-visible:ring-ring cursor-pointer list-none rounded-xl focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                <CardHeader className="flex flex-row items-center justify-between py-3.5">
                  <div className="flex flex-col gap-2">
                    <CardTitle>{name}</CardTitle>
                    <CardDescription>
                      {windows?.length ?? 0}{" "}
                      {windows?.length === 1 ? "window" : "windows"}
                    </CardDescription>
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0 group-open:rotate-90"
                  />
                </CardHeader>
              </summary>
              <CardContent className="flex flex-col gap-3 pb-3.5">
                {windows?.map((comparison) => (
                  <AnchorWindowCard
                    key={comparison.key}
                    comparison={comparison}
                    anchorMonitors={anchor.monitors}
                    currentMonitors={currentLayout?.monitors}
                    actions={actions}
                    busy={busy}
                    isSaving={
                      busy && comparison.currentWindow?.id === savingWindowId
                    }
                  />
                ))}
              </CardContent>
            </details>
          </Card>
        ))}
      </section>
    </div>
  );
}

export function AnchorLayoutDetails({
  name,
  actions,
  busy,
  savingWindowId,
}: {
  name: string;
  actions: Omit<AnchorWindowActions, "revealInFinder">;
  busy: boolean;
  savingWindowId?: string;
}) {
  const { data, isLoading, error } = useQuery({
    ...queryUtils.anchors.get.queryOptions({ input: { name } }),
    refetchInterval: 10_000,
  });
  const current = useQuery({
    ...queryUtils.windows.current.queryOptions(),
    refetchInterval: 10_000,
  });
  if (isLoading || current.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Unable to load layout</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    );
  }
  return data ? (
    <>
      {current.error && (
        <Alert variant="destructive">
          <AlertTitle>Unable to load current windows</AlertTitle>
          <AlertDescription>{current.error.message}</AlertDescription>
        </Alert>
      )}
      <LayoutContents
        anchor={data}
        currentLayout={current.isError ? undefined : current.data}
        actions={{
          ...actions,
          revealInFinder: async () => revealAnchorInFinder(data.name),
        }}
        busy={busy}
        savingWindowId={savingWindowId}
      />
    </>
  ) : null;
}
