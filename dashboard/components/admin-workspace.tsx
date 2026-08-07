"use client"

import * as React from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import {
  Building2Icon,
  CalendarPlusIcon,
  SearchIcon,
  StoreIcon,
  UserPlusIcon,
} from "lucide-react"

import type { ShopRow } from "@/lib/dashboard-types"
import { loadAdminShopPage, provisionShop } from "@/lib/pos-service"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

type Plan = "WEEKLY" | "MONTHLY" | "ANNUAL"
type FormMode = "create" | "renew"

const statusVariant = (status: string) =>
  status === "ACTIVE"
    ? "secondary"
    : ["SUSPENDED", "EXPIRED", "CLOSED"].includes(status)
      ? "destructive"
      : "outline"

export function AdminWorkspace({ client }: { client: SupabaseClient }) {
  const [shops, setShops] = React.useState<ShopRow[]>([])
  const [total, setTotal] = React.useState(0)
  const [query, setQuery] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [formMode, setFormMode] = React.useState<FormMode>("create")
  const [target, setTarget] = React.useState<ShopRow | null>(null)
  const [statusTarget, setStatusTarget] = React.useState<ShopRow | null>(null)
  const [plan, setPlan] = React.useState<Plan>("MONTHLY")
  const [pending, setPending] = React.useState(false)
  const [form, setForm] = React.useState({
    shopName: "",
    ownerName: "",
    ownerEmail: "",
    ownerPhone: "",
  })
  const requestId = React.useRef(crypto.randomUUID())

  const refresh = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await loadAdminShopPage(client, query, 0)
      setShops(result.rows)
      setTotal(result.total)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Shop accounts could not load."
      )
    } finally {
      setLoading(false)
    }
  }, [client, query])

  React.useEffect(() => {
    let active = true
    void loadAdminShopPage(client, "", 0)
      .then((result) => {
        if (!active) return
        setShops(result.rows)
        setTotal(result.total)
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Shop accounts could not load."
          )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [client])

  const openCreate = () => {
    setFormMode("create")
    setTarget(null)
    setForm({ shopName: "", ownerName: "", ownerEmail: "", ownerPhone: "" })
    setPlan("MONTHLY")
    setError(null)
    requestId.current = crypto.randomUUID()
    setSheetOpen(true)
  }

  const openRenew = (shop: ShopRow) => {
    setFormMode("renew")
    setTarget(shop)
    setPlan(
      ["WEEKLY", "MONTHLY", "ANNUAL"].includes(shop.plan)
        ? (shop.plan as Plan)
        : "MONTHLY"
    )
    setError(null)
    setSheetOpen(true)
  }

  const submit = async () => {
    if (
      formMode === "create" &&
      (!form.shopName.trim() ||
        !form.ownerName.trim() ||
        !form.ownerEmail.trim())
    )
      return setError("Shop name, owner name and owner email are required.")
    setPending(true)
    setError(null)
    try {
      await provisionShop(
        client,
        formMode === "renew"
          ? { action: "renew", shopId: target?.id, plan }
          : {
              action: "create",
              requestId: requestId.current,
              shopName: form.shopName.trim(),
              ownerName: form.ownerName.trim(),
              ownerEmail: form.ownerEmail.trim(),
              ownerPhone: form.ownerPhone.trim() || null,
              plan,
            }
      )
      setSheetOpen(false)
      await refresh()
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Shop request failed."
      )
    } finally {
      setPending(false)
    }
  }

  const changeStatus = async () => {
    if (!statusTarget) return
    const shop = statusTarget
    const action = shop.status === "SUSPENDED" ? "activate" : "suspend"
    setPending(true)
    setError(null)
    try {
      await provisionShop(client, { action, shopId: shop.id })
      setStatusTarget(null)
      await refresh()
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Shop request failed."
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
            Platform administration
          </p>
          <h2 className="mt-2 text-3xl font-bold">Shop accounts</h2>
          <p className="mt-1 text-muted-foreground">
            Create owners, control subscriptions and protect shop access.
          </p>
        </div>
        <Button onClick={openCreate}>
          <UserPlusIcon data-icon="inline-start" />
          Add shop and invite owner
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Registered shops</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{total}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Active access</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {shops.filter((shop) => shop.status === "ACTIVE").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Needs attention</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {shops.filter((shop) => shop.status !== "ACTIVE").length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <form
        className="flex max-w-xl gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void refresh()
        }}
      >
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search shop or owner email"
          aria-label="Search shop accounts"
        />
        <Button type="submit" variant="outline">
          <SearchIcon data-icon="inline-start" />
          Search
        </Button>
      </form>

      {error && !sheetOpen ? (
        <Alert variant="destructive">
          <AlertTitle>Shop request failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <Card>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Shop</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Access ends</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shops.map((shop) => (
                    <TableRow key={shop.id}>
                      <TableCell>
                        <div className="font-medium">{shop.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {shop.owner} · {shop.products} products
                        </div>
                      </TableCell>
                      <TableCell>{shop.plan}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(shop.status)}>
                          {shop.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {shop.endsAt
                          ? new Date(shop.endsAt).toLocaleDateString("en-KE", {
                              dateStyle: "medium",
                            })
                          : "Not set"}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openRenew(shop)}
                          >
                            <CalendarPlusIcon data-icon="inline-start" />
                            Renew
                          </Button>
                          <Button
                            size="sm"
                            variant={
                              shop.status === "SUSPENDED"
                                ? "default"
                                : "destructive"
                            }
                            disabled={pending}
                            onClick={() => setStatusTarget(shop)}
                          >
                            {shop.status === "SUSPENDED"
                              ? "Activate"
                              : "Suspend"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {formMode === "create" ? "Add a shop" : `Renew ${target?.name}`}
            </SheetTitle>
            <SheetDescription>
              {formMode === "create"
                ? "Create the tenant and send its owner a secure password-setup invitation."
                : "Extend access from the current subscription expiry date."}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 px-4">
            {formMode === "create" ? (
              <FieldGroup>
                {(
                  [
                    ["shopName", "Shop name", "text"],
                    ["ownerName", "Owner name", "text"],
                    ["ownerEmail", "Owner email", "email"],
                    ["ownerPhone", "Owner phone", "tel"],
                  ] as const
                ).map(([key, label, type]) => (
                  <Field key={key}>
                    <FieldLabel htmlFor={`admin-${key}`}>{label}</FieldLabel>
                    <Input
                      id={`admin-${key}`}
                      type={type}
                      required={key !== "ownerPhone"}
                      value={form[key]}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          [key]: event.target.value,
                        }))
                      }
                    />
                  </Field>
                ))}
              </FieldGroup>
            ) : null}
            <Field>
              <FieldLabel>Subscription plan</FieldLabel>
              <ToggleGroup
                type="single"
                value={plan}
                onValueChange={(value) => value && setPlan(value as Plan)}
                variant="outline"
              >
                <ToggleGroupItem value="WEEKLY">Weekly</ToggleGroupItem>
                <ToggleGroupItem value="MONTHLY">Monthly</ToggleGroupItem>
                <ToggleGroupItem value="ANNUAL">Annual</ToggleGroupItem>
              </ToggleGroup>
            </Field>
            {error ? (
              <Alert variant="destructive">
                <AlertTitle>Shop could not be saved</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <SheetFooter>
            <Button disabled={pending} onClick={() => void submit()}>
              {formMode === "create" ? (
                <Building2Icon data-icon="inline-start" />
              ) : (
                <StoreIcon data-icon="inline-start" />
              )}
              {pending
                ? "Saving..."
                : formMode === "create"
                  ? "Create shop and invite owner"
                  : "Confirm renewal"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <Sheet
        open={Boolean(statusTarget)}
        onOpenChange={(open) => !open && setStatusTarget(null)}
      >
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {statusTarget?.status === "SUSPENDED" ? "Activate" : "Suspend"}{" "}
              {statusTarget?.name}
            </SheetTitle>
            <SheetDescription>
              This changes whether the shop owner and staff can access
              operational POS data.
            </SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button
              variant={
                statusTarget?.status === "SUSPENDED" ? "default" : "destructive"
              }
              disabled={pending}
              onClick={() => void changeStatus()}
            >
              Confirm{" "}
              {statusTarget?.status === "SUSPENDED"
                ? "activation"
                : "suspension"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  )
}
