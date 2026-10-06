import type { AnchorConfig } from "@shipworthy/anchor";
import { useQuery } from "@tanstack/react-query";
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
import { queryUtils } from "@/frontend/lib/orpc";

export function LayoutContents({ anchor }: { anchor: AnchorConfig }) {
  const id = useId();
  const apps = Object.entries(
    Object.groupBy(anchor.windows, (window) => window.appName)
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
        {anchor.monitors.map((monitor) => (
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
            <CardContent className="text-sm">
              Position: ({monitor.x}, {monitor.y})
            </CardContent>
          </Card>
        ))}
      </section>
      <section className="flex flex-col gap-3" aria-labelledby={`${id}-apps`}>
        <h2 id={`${id}-apps`} className="text-lg font-semibold">
          Apps
        </h2>
        {apps.length === 0 && (
          <p className="text-muted-foreground">No apps saved in this layout.</p>
        )}
        {apps.map(([name, windows]) => (
          <Card key={name}>
            <CardHeader>
              <CardTitle>{name}</CardTitle>
              <CardDescription>
                {windows?.length ?? 0}{" "}
                {windows?.length === 1 ? "window" : "windows"}
              </CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>
      <section
        className="flex flex-col gap-3"
        aria-labelledby={`${id}-windows`}
      >
        <h2 id={`${id}-windows`} className="text-lg font-semibold">
          Windows
        </h2>
        {anchor.windows.length === 0 && (
          <p className="text-muted-foreground">
            No windows saved in this layout.
          </p>
        )}
        {anchor.windows.map((window) => (
          <Card
            key={`${window.id}-${window.x}-${window.y}-${window.width}-${window.height}`}
          >
            <CardHeader>
              <CardTitle>{window.title || "Untitled window"}</CardTitle>
              <CardDescription>
                {window.appName} ·{" "}
                {anchor.monitors.find(
                  (monitor) => monitor.id === window.monitorId
                )?.name || "Unknown monitor"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-4 text-sm">
              <span>
                Position: ({window.x}, {window.y})
              </span>
              <span>
                Size: {window.width} × {window.height}
              </span>
              {window.isMinimized && (
                <Badge variant="secondary">Minimized</Badge>
              )}
              {window.isMaximized && (
                <Badge variant="secondary">Maximized</Badge>
              )}
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}

export function AnchorLayoutDetails({ name }: { name: string }) {
  const { data, isLoading, error } = useQuery(
    queryUtils.anchors.get.queryOptions({ input: { name } })
  );
  if (isLoading) {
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
  return data ? <LayoutContents anchor={data} /> : null;
}
