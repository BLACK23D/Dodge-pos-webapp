"use client"

import { RefreshCwIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

export function SiteHeader({
  title,
  preview,
  refreshing,
  onRefresh,
}: {
  title: string
  preview: boolean
  refreshing: boolean
  onRefresh: () => void
}) {
  return (
    <header className="flex min-h-(--header-height) shrink-0 items-center border-b bg-background/90 backdrop-blur-xl">
      <div className="flex w-full items-center gap-2 px-4 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-1 data-[orientation=vertical]:h-4"
        />
        <h1 className="truncate text-sm font-medium sm:text-base">{title}</h1>
        {preview ? (
          <Badge variant="outline" className="hidden sm:inline-flex">
            Preview data
          </Badge>
        ) : null}
        <Button
          className="ml-auto"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCwIcon
            data-icon="inline-start"
            className={refreshing ? "animate-spin" : undefined}
          />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>
    </header>
  )
}
