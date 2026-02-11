import { useQuery } from "@tanstack/react-query";
import { AppWindow } from "lucide-react";
import { useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { queryUtils } from "@/frontend/lib/orpc";
import { useScreenView } from "@/frontend/providers/screen";

export function WindowsView() {
  const { state } = useScreenView();
  const { data: windows, isLoading } = useQuery(
    queryUtils.windows.list.queryOptions()
  );

  const windowsList = useMemo(() => {
    if (!windows?.length) return [];
    if (!state?.appName) return windows;

    return windows.filter((window) => {
      return window.appName === state.appName;
    });
  }, [windows, state?.appName]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/4" />
          <div className="h-24 bg-muted rounded" />
          <div className="h-24 bg-muted rounded" />
          <div className="h-24 bg-muted rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Windows</h1>
        <p className="text-muted-foreground">
          Application windows for {state?.appName || "all saved anchors"}
        </p>
      </div>

      {windows?.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No windows detected.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {windowsList.map((window) => (
            <Card
              key={`${window.appName}-${window.title}-${window.x}-${window.y}`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <AppWindow className="size-5 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-lg truncate">
                      {window.title || "Untitled Window"}
                    </CardTitle>
                    <CardDescription>{window.appName}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Position:</span>
                    <span className="ml-2">
                      ({window.x}, {window.y})
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Size:</span>
                    <span className="ml-2">
                      {window.width} × {window.height}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
