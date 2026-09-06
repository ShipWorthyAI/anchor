import { useQuery } from "@tanstack/react-query";
import { AppWindow } from "lucide-react";

import { Button } from "@/frontend/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/frontend/components/ui/card";
import { queryUtils } from "@/frontend/lib/orpc";
import { useScreenView } from "@/frontend/providers/screen";

export function AppsView() {
  const { setActiveView } = useScreenView();
  const { data: apps, isLoading } = useQuery(
    queryUtils.apps.list.queryOptions()
  );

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
        <h1 className="text-2xl font-bold">Apps</h1>
        <p className="text-muted-foreground">Currently open applications</p>
      </div>

      {apps?.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center">
            No apps detected.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {apps?.map((app) => (
            <Card key={app.name}>
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <AppWindow className="text-muted-foreground size-5" />
                  <div className="min-w-0 flex-1">
                    <CardTitle className="truncate text-lg">
                      {app.name}
                    </CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setActiveView({
                        state: { appName: app.name },
                        view: "windows",
                      });
                    }}
                  >
                    {app.windows.length} windows
                  </Button>
                  <Button variant="outline">Open App</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
