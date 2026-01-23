import { useQuery } from "@tanstack/react-query";
import { Monitor } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { queryUtils } from "@/frontend/lib/orpc";

export function MonitorsView() {
  const { data: monitors, isLoading } = useQuery(
    queryUtils.monitors.list.queryOptions()
  );

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4" />
          <div className="h-32 bg-muted rounded" />
          <div className="h-32 bg-muted rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Monitors</h1>
        <p className="text-muted-foreground">Currently connected displays</p>
      </div>

      {monitors?.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No monitors detected.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {monitors?.map((monitor) => (
            <Card key={`${monitor.name}-${monitor.x}-${monitor.y}`}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Monitor className="size-5 text-muted-foreground" />
                  <div>
                    <CardTitle className="text-lg">
                      {monitor.name || "Unknown Monitor"}
                    </CardTitle>
                    <CardDescription>
                      {monitor.width} × {monitor.height}
                      {monitor.scaleFactor && monitor.scaleFactor !== 1 && (
                        <span> @ {monitor.scaleFactor}x</span>
                      )}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Position:</span>
                    <span className="ml-2">
                      ({monitor.x}, {monitor.y})
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Size:</span>
                    <span className="ml-2">
                      {monitor.width} × {monitor.height}
                    </span>
                  </div>
                  {monitor.scaleFactor && (
                    <div>
                      <span className="text-muted-foreground">
                        Scale Factor:
                      </span>
                      <span className="ml-2">{monitor.scaleFactor}x</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
