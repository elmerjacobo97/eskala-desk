"use client";

import Link from "next/link";

import { DeskLogo } from "@/components/desk-logo";
import { DeskMark } from "@/components/desk-mark";
import { EskalaSignature } from "@/components/eskala-signature";
import { NavMain } from "@/components/layout/nav-main";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

interface AppSidebarProps {
  activePath: string;
  version: string;
}

export function AppSidebar({ activePath, version }: AppSidebarProps) {
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Eskala Desk"
              className="hover:bg-transparent active:bg-transparent"
              render={
                <Link
                  href="/"
                  aria-label="Eskala Desk"
                  onClick={() => setOpenMobile(false)}
                />
              }
            >
              <DeskLogo className="group-data-[collapsible=icon]:hidden" />
              {/* The menu button forces 16px on every icon inside it. */}
              <DeskMark className="mx-auto hidden size-[22px]! group-data-[collapsible=icon]:block" />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain activePath={activePath} />
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center justify-between gap-2 px-1 pb-1 group-data-[collapsible=icon]:hidden">
          <EskalaSignature />
          <span className="text-xs tabular-nums text-muted-foreground">v{version}</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
