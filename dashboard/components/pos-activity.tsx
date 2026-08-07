import { CircleDollarSignIcon, StoreIcon } from "lucide-react"

import type { DashboardData } from "@/lib/dashboard-types"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const money = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 0,
})

const statusVariant = (status: string) =>
  ["ACTIVE", "PAID"].includes(status)
    ? "secondary"
    : ["SUSPENDED", "EXPIRED", "FAILED"].includes(status)
      ? "destructive"
      : "outline"

export function PosActivity({ data }: { data: DashboardData }) {
  const empty =
    data.mode === "admin" ? data.shops.length === 0 : data.sales.length === 0

  return (
    <div id="activity" className="px-4 lg:px-6">
      <Card>
        <CardHeader>
          <CardTitle>
            {data.mode === "admin" ? "Shop accounts" : "Recent sales"}
          </CardTitle>
          <CardDescription>
            {data.mode === "admin"
              ? "The first 100 accounts from the paginated platform-admin read model."
              : "Latest tenant-scoped sales in your current shop."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {empty ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {data.mode === "admin" ? (
                    <StoreIcon />
                  ) : (
                    <CircleDollarSignIcon />
                  )}
                </EmptyMedia>
                <EmptyTitle>
                  {data.mode === "admin" ? "No shops found" : "No sales yet"}
                </EmptyTitle>
                <EmptyDescription>
                  {data.mode === "admin"
                    ? "Provision a shop from the existing administration workflow."
                    : "Completed sales will appear here automatically."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent />
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  {data.mode === "admin" ? (
                    <TableRow>
                      <TableHead>Shop</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Products</TableHead>
                      <TableHead>Access ends</TableHead>
                    </TableRow>
                  ) : (
                    <TableRow>
                      <TableHead>Sale</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  )}
                </TableHeader>
                <TableBody>
                  {data.mode === "admin"
                    ? data.shops.map((shop) => (
                        <TableRow key={shop.id}>
                          <TableCell>
                            <div className="font-medium">{shop.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {shop.owner}
                            </div>
                          </TableCell>
                          <TableCell>{shop.plan}</TableCell>
                          <TableCell>
                            <Badge variant={statusVariant(shop.status)}>
                              {shop.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {shop.products.toLocaleString("en-KE")}
                          </TableCell>
                          <TableCell>
                            {shop.endsAt
                              ? new Date(shop.endsAt).toLocaleDateString(
                                  "en-KE",
                                  { dateStyle: "medium" }
                                )
                              : "Not set"}
                          </TableCell>
                        </TableRow>
                      ))
                    : data.sales.map((sale) => (
                        <TableRow key={sale.id}>
                          <TableCell>
                            <div className="font-medium">#{sale.id}</div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(sale.date).toLocaleString("en-KE", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </div>
                          </TableCell>
                          <TableCell>{sale.customer}</TableCell>
                          <TableCell>{sale.payment}</TableCell>
                          <TableCell>
                            <Badge variant={statusVariant(sale.status)}>
                              {sale.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {money.format(sale.total)}
                          </TableCell>
                        </TableRow>
                      ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
