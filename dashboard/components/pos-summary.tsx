import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  ShieldCheckIcon,
} from "lucide-react"

import type { DashboardData } from "@/lib/dashboard-types"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function PosSummary({ data }: { data: DashboardData }) {
  return (
    <>
      <div
        id="overview"
        className="grid grid-cols-1 gap-4 px-4 lg:px-6 @xl/main:grid-cols-2 @5xl/main:grid-cols-4"
      >
        {data.metrics.map((metric) => (
          <Card
            key={metric.label}
            className="bg-gradient-to-t from-primary/5 to-card shadow-xs"
          >
            <CardHeader>
              <CardDescription>{metric.label}</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {metric.value}
              </CardTitle>
            </CardHeader>
            <CardFooter className="flex items-start justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{metric.detail}</span>
              {metric.tone ? (
                <Badge
                  variant={
                    metric.tone === "critical" ? "destructive" : "outline"
                  }
                >
                  <AlertCircleIcon data-icon="inline-start" />
                  Review
                </Badge>
              ) : (
                <ArrowUpRightIcon
                  className="text-muted-foreground"
                  aria-hidden="true"
                />
              )}
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 px-4 lg:grid-cols-[1.4fr_1fr] lg:px-6">
        <div className="grid gap-3">
          {data.alerts.map((alert) => (
            <Alert
              key={alert.title}
              variant={alert.severity === "warning" ? "destructive" : "default"}
            >
              {alert.severity === "warning" ? (
                <AlertCircleIcon />
              ) : (
                <ShieldCheckIcon />
              )}
              <AlertTitle>{alert.title}</AlertTitle>
              <AlertDescription>{alert.description}</AlertDescription>
            </Alert>
          ))}
        </div>
        <Card>
          <CardHeader>
            <CardDescription>
              {data.mode === "admin"
                ? "Operational boundary"
                : "Current access"}
            </CardDescription>
            <CardTitle>
              {data.mode === "admin"
                ? "Platform controls"
                : data.plan || "No access plan"}
            </CardTitle>
          </CardHeader>
          <CardFooter className="flex-col items-stretch gap-3 text-sm">
            {data.mode === "shop" ? (
              <>
                <div className="flex justify-between gap-3 rounded-lg border bg-muted/40 p-3 text-muted-foreground">
                  <span>Active until</span>
                  <span>
                    {data.subscriptionEndsAt
                      ? new Date(data.subscriptionEndsAt).toLocaleDateString(
                          "en-KE",
                          { dateStyle: "medium" }
                        )
                      : "No expiry"}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                Platform metrics use the paginated admin RPC. Shop sales remain
                behind tenant RLS and are never merged in the browser.
              </p>
            )}
          </CardFooter>
        </Card>
      </div>
    </>
  )
}
