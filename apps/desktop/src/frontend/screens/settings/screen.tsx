import { Anchor, AppWindow, Monitor } from "lucide-react";
import { useState } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "../../components/ui/sidebar";
import { AnchorsView } from "./components/AnchorsView";
import { MonitorsView } from "./components/MonitorsView";
import { WindowsView } from "./components/WindowsView";

type View = "anchors" | "monitors" | "windows";

export function SettingsScreen() {
  const [activeView, setActiveView] = useState<View>("anchors");

  return (
    <SidebarProvider className="h-screen">
      <Sidebar collapsible="none" variant="inset" className="h-screen">
        <SidebarHeader>
          <h2 className="text-lg font-semibold px-2">Settings</h2>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={activeView === "anchors"}
                onClick={() => setActiveView("anchors")}
              >
                <Anchor className="size-4" />
                Anchors
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={activeView === "monitors"}
                onClick={() => setActiveView("monitors")}
              >
                <Monitor className="size-4" />
                Monitors
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={activeView === "windows"}
                onClick={() => setActiveView("windows")}
              >
                <AppWindow className="size-4" />
                Windows
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>

      <SidebarInset className="h-screen overflow-auto">
        {activeView === "anchors" && <AnchorsView />}
        {activeView === "monitors" && <MonitorsView />}
        {activeView === "windows" && <WindowsView />}
      </SidebarInset>
    </SidebarProvider>
  );
}
