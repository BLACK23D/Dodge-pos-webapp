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

type NavItem = { title: string; url: string; icon: LucideIcon }

const shopNav: NavItem[] = [
  { title: "Overview", url: "#overview", icon: LayoutDashboardIcon },
  { title: "Sales", url: "#sales", icon: ReceiptTextIcon },
  { title: "Recent activity", url: "#activity", icon: BarChart3Icon },
  { title: "Inventory", url: "../index.html#products", icon: BoxesIcon },
  { title: "Payments", url: "../index.html#operations", icon: CreditCardIcon },
]

const adminNav: NavItem[] = [
  { title: "Overview", url: "#overview", icon: LayoutDashboardIcon },
  { title: "Shop accounts", url: "#activity", icon: StoreIcon },
  { title: "Subscriptions", url: "#overview", icon: CreditCardIcon },
  { title: "Owner invitations", url: "../index.html", icon: UsersIcon },
  { title: "Access controls", url: "#security", icon: ShieldCheckIcon },
]

export function AppSidebar({
  data,
  onSignOut,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  data: DashboardData
  onSignOut: () => void
}) {
  const items = data.mode === "admin" ? adminNav : shopNav

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg">
              <a href="#overview">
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
              </a>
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
              {items.map((item, index) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton
                    asChild
                    isActive={index === 0}
                    tooltip={item.title}
                  >
                    <a href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </a>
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
                <SidebarMenuButton asChild tooltip="Settings">
                  <a href="../index.html#settings">
                    <Settings2Icon />
                    <span>POS settings</span>
                  </a>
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
