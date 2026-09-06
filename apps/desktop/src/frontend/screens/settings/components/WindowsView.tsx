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

  const appName = state?.appName;
  const windowsList = useMemo(() => {
    if (!windows?.length) {
      return [];
    }
    if (!appName) {
      return windows;
    }

    return windows.filter((window) => window.appName === appName);
  }, [windows, appName]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="bg-muted h-8 w-1/4 rounded" />
          <div className="bg-muted h-24 rounded" />
          <div className="bg-muted h-24 rounded" />
          <div className="bg-muted h-24 rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Windows</h1>
        <p className="text-muted-foreground">
          Application windows for {state?.appName || "all saved anchors"}
        </p>
      </div>

      {windows?.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center">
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
                  <AppWindow className="text-muted-foreground size-5" />
                  <div className="min-w-0 flex-1">
                    <CardTitle className="truncate text-lg">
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
