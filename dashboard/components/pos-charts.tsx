"use client"

import * as React from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts"

import type { DashboardData } from "@/lib/dashboard-types"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const salesConfig = {
  cash: { label: "Cash", color: "var(--chart-1)" },
  mpesa: { label: "M-PESA", color: "var(--chart-2)" },
} satisfies ChartConfig

const distributionConfig = {
  value: { label: "Total" },
  active: { label: "Active", color: "var(--chart-1)" },
  due: { label: "Due soon", color: "var(--chart-3)" },
  suspended: { label: "Suspended", color: "var(--chart-4)" },
  other: { label: "Other", color: "var(--chart-5)" },
} satisfies ChartConfig

export function PosCharts({ data }: { data: DashboardData }) {
  const [range, setRange] = React.useState("30")
  const days = Number(range)
  const visibleTrend = data.trend.slice(-days)
  const money = React.useMemo(
    () =>
      new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        maximumFractionDigits: 0,
      }),
    []
  )

  return (
    <div className="grid gap-4 px-4 lg:grid-cols-[1.6fr_1fr] lg:px-6">
      <Card id="sales" className="overflow-hidden">
        <CardHeader>
          <CardTitle>
            {data.mode === "admin" ? "Network activity" : "Sales movement"}
          </CardTitle>
          <CardDescription>
            {data.mode === "admin"
              ? "Historical network revenue is not exposed by the admin contract."
              : "Paid cash and M-PESA sales from your current shop."}
          </CardDescription>
          {data.mode === "shop" ? (
            <ToggleGroup
              type="single"
              value={range}
              onValueChange={(value) => value && setRange(value)}
              variant="outline"
              size="sm"
              aria-label="Chart time range"
            >
              <ToggleGroupItem value="7">7 days</ToggleGroupItem>
              <ToggleGroupItem value="14">14 days</ToggleGroupItem>
              <ToggleGroupItem value="30">30 days</ToggleGroupItem>
            </ToggleGroup>
          ) : null}
        </CardHeader>
        <CardContent>
          {data.mode === "shop" ? (
            <ChartContainer
              config={salesConfig}
              className="min-h-[270px] w-full"
            >
              <AreaChart
                accessibilityLayer
                data={visibleTrend}
                margin={{ left: 4, right: 4 }}
              >
                <defs>
                  <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-cash)"
                      stopOpacity={0.55}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-cash)"
                      stopOpacity={0.04}
                    />
                  </linearGradient>
                  <linearGradient id="mpesaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor="var(--color-mpesa)"
                      stopOpacity={0.45}
                    />
                    <stop
                      offset="95%"
                      stopColor="var(--color-mpesa)"
                      stopOpacity={0.03}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tickMargin={10}
                  minTickGap={28}
                  tickFormatter={(value) =>
                    new Date(value).toLocaleDateString("en-KE", {
                      day: "numeric",
                      month: "short",
                    })
                  }
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      indicator="line"
                      formatter={(value, name) => (
                        <div className="flex w-full min-w-40 items-center justify-between gap-4">
                          <span className="text-muted-foreground">
                            {salesConfig[
                              String(name) as keyof typeof salesConfig
                            ]?.label ?? String(name)}
                          </span>
                          <span className="font-mono font-medium tabular-nums">
                            {money.format(
                              Number(Array.isArray(value) ? value[0] : value)
                            )}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Area
                  dataKey="cash"
                  type="monotone"
                  fill="url(#cashFill)"
                  stroke="var(--color-cash)"
                  strokeWidth={2}
                  stackId="sales"
                />
                <Area
                  dataKey="mpesa"
                  type="monotone"
                  fill="url(#mpesaFill)"
                  stroke="var(--color-mpesa)"
                  strokeWidth={2}
                  stackId="sales"
                />
              </AreaChart>
            </ChartContainer>
          ) : (
            <div className="flex min-h-[270px] items-center justify-center rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              Add a tenant-safe platform analytics RPC before showing historical
              revenue here. The dashboard will not estimate or combine private
              shop sales.
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {data.mode === "admin"
              ? "Account distribution"
              : "Payment mix today"}
          </CardTitle>
          <CardDescription>
            {data.mode === "admin"
              ? "Current subscription and access state."
              : "Tender totals from today’s owner report."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer
            config={distributionConfig}
            className="min-h-[270px] w-full"
          >
            <BarChart
              accessibilityLayer
              data={data.distribution}
              layout="vertical"
              margin={{ left: 10, right: 14 }}
            >
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="label"
                type="category"
                axisLine={false}
                tickLine={false}
                width={82}
              />
              <XAxis dataKey="value" type="number" hide />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    hideLabel
                    formatter={(value, _name, item) => (
                      <div className="flex w-full min-w-36 items-center justify-between gap-4">
                        <span className="text-muted-foreground">
                          {String(item.payload?.label ?? "Total")}
                        </span>
                        <span className="font-mono font-medium tabular-nums">
                          {data.mode === "shop"
                            ? money.format(
                                Number(Array.isArray(value) ? value[0] : value)
                              )
                            : Number(
                                Array.isArray(value) ? value[0] : value
                              ).toLocaleString("en-KE")}
                        </span>
                      </div>
                    )}
                  />
                }
              />
              <Bar dataKey="value" radius={6} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  )
}
