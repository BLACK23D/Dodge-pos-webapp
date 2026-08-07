"use client"

import Image from "next/image"
import type { LucideIcon } from "lucide-react"
import {
  BarChart3Icon,
  BoxesIcon,
  CreditCardIcon,
  LayoutDashboardIcon,
  ReceiptTextIcon,
  Settings2Icon,
  ShieldCheckIcon,
  StoreIcon,
  UsersIcon,
} from "lucide-react"

import type { DashboardData } from "@/lib/dashboard-types"
import type { PosView } from "@/components/pos-workspace"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export type DashboardView = "overview" | "shops" | PosView
type NavItem = { title: string; view: DashboardView; icon: LucideIcon }

const shopNav: NavItem[] = [
  { title: "Overview", view: "overview", icon: LayoutDashboardIcon },
  { title: "New transaction", view: "sales", icon: ReceiptTextIcon },
  { title: "Orders", view: "orders", icon: BarChart3Icon },
  { title: "Inventory", view: "inventory", icon: BoxesIcon },
  { title: "Operations", view: "operations", icon: CreditCardIcon },
]

const adminNav: NavItem[] = [
  { title: "Overview", view: "overview", icon: LayoutDashboardIcon },
  { title: "Shop accounts", view: "shops", icon: StoreIcon },
  { title: "Subscriptions", view: "shops", icon: CreditCardIcon },
  { title: "Owner invitations", view: "shops", icon: UsersIcon },
  { title: "Access controls", view: "overview", icon: ShieldCheckIcon },
]

export function AppSidebar({
  data,
  activeView,
  onNavigate,
  onSignOut,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  data: DashboardData
  activeView: DashboardView
  onNavigate: (view: DashboardView) => void
  onSignOut: () => void
}) {
  const items = data.mode === "admin" ? adminNav : shopNav

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={() => onNavigate("overview")}>
              <Image
                src="/dodge-pos-icon.png"
                width={36}
                height={36}
                alt="Dodge POS"
                className="size-9 rounded-xl"
                priority
              />
              <span className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">Dodge POS</span>
                <span className="truncate text-xs text-muted-foreground">
                  {data.shopName}
                </span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>
            {data.mode === "admin" ? "Platform" : "Shop workspace"}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    isActive={activeView === item.view}
                    tooltip={item.title}
                    onClick={() => onNavigate(item.view)}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Settings"
                  isActive={activeView === "settings"}
                  onClick={() => onNavigate("settings")}
                >
                  <Settings2Icon />
                  <span>POS settings</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{ name: data.userName, email: data.userEmail, role: data.role }}
          onSignOut={onSignOut}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
