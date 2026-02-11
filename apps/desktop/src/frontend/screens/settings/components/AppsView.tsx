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
        <h1 className="text-2xl font-bold">Apps</h1>
        <p className="text-muted-foreground">Currently open applications</p>
      </div>

      {apps?.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No apps detected.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {apps?.map((app) => (
            <Card key={app.name}>
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <AppWindow className="size-5 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-lg truncate">
                      {app.name}
                    </CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <Button
                    variant="outline"
                    onClick={() =>
                      setActiveView({
                        view: "windows",
                        state: { appName: app.name },
                      })
                    }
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
