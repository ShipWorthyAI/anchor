import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Anchor, AppWindow, Monitor } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { queryUtils } from "@/frontend/lib/orpc";
import { initTray } from "@/frontend/lib/tray";

import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
} from "../../components/ui/sidebar";
import { useScreenView } from "../../providers/screen";
import { AnchorsView } from "./components/AnchorsView";
import { AppsView } from "./components/AppsView";
import { MonitorsView } from "./components/MonitorsView";
import { WindowsView } from "./components/WindowsView";

function WindowsAppsList() {
  const { state, setActiveView } = useScreenView();
  const { data: apps } = useQuery(queryUtils.apps.list.queryOptions());

  if (!apps?.length) {
    return null;
  }

  return (
    <SidebarMenuSub>
      {apps?.map((app) => (
        <SidebarMenuSubItem key={app.name}>
          <SidebarMenuSubButton
            className="truncate"
            isActive={state?.appName === app.name}
            onClick={() => {
              setActiveView({ state: { appName: app.name }, view: "windows" });
            }}
          >
            {app.name}
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      ))}
    </SidebarMenuSub>
  );
}

export function SettingsScreen() {
  const { view, setActiveView } = useScreenView();
  const queryClient = useQueryClient();
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    const initialize = async () => {
      try {
        const stop = await initTray({
          showAnchors: (newAnchor) => {
            setActiveView({ view: "anchors", state: { newAnchor } });
            void queryClient.invalidateQueries();
          },
          onSaved: async () => {
            await queryClient.invalidateQueries();
          },
        });
        if (disposed) {
          stop();
        } else {
          cleanup = stop;
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Unable to initialize menu"
        );
      }
    };
    void initialize();
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [queryClient, setActiveView]);

  return (
    <SidebarProvider className="h-screen">
      <Sidebar collapsible="none" variant="inset" className="h-screen">
        <SidebarHeader>
          <h2 className="px-2 text-lg font-semibold">Settings</h2>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={view === "anchors"}
                onClick={() => {
                  setActiveView({ view: "anchors" });
                }}
              >
                <Anchor className="size-4" />
                Anchors
              </SidebarMenuButton>
            </SidebarMenuItem>

            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={view === "monitors"}
                onClick={() => {
                  setActiveView({ view: "monitors" });
                }}
              >
                <Monitor className="size-4" />
                Monitors
              </SidebarMenuButton>
            </SidebarMenuItem>

            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={view === "windows"}
                onClick={() => {
                  setActiveView({ view: "windows" });
                }}
              >
                <AppWindow className="size-4" />
                Windows
              </SidebarMenuButton>

              <WindowsAppsList />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>

      <SidebarInset className="h-screen overflow-auto">
        {view === "anchors" && <AnchorsView />}
        {view === "monitors" && <MonitorsView />}
        {view === "apps" && <AppsView />}
        {view === "windows" && <WindowsView />}
      </SidebarInset>
    </SidebarProvider>
  );
}
