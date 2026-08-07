"use client"

import * as React from "react"
import type { SupabaseClient } from "@supabase/supabase-js"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  PackagePlusIcon,
  PlusIcon,
  SearchIcon,
  ShoppingCartIcon,
  SlidersHorizontalIcon,
} from "lucide-react"

import {
  calculateCart,
  nextQuantity,
  type CartLine,
  type OrderMode,
  type PaymentMethod,
  type PosProduct,
  validateTender,
} from "@/lib/pos-domain"
import { queueOfflineOrder, syncOfflineOrders } from "@/lib/pos-offline"
import {
  addProduct,
  createPosOrder,
  loadOrders,
  loadOwnerOperations,
  loadPosBootstrap,
  updateKenyaSettings,
  updateOrderStatus,
  type KenyaSettings,
  type OwnerOperations,
  type PosBootstrap,
  type PosOrder,
} from "@/lib/pos-service"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

export type PosView =
  "sales" | "inventory" | "orders" | "operations" | "settings"

const money = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  minimumFractionDigits: 2,
})

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "The request could not be completed."

function WorkspaceLoading() {
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-3 lg:p-6">
      {Array.from({ length: 9 }, (_, index) => (
        <Skeleton key={index} className="h-48 rounded-xl" />
      ))}
    </div>
  )
}

export function PosWorkspace({
  client,
  userId,
  role,
  view,
}: {
  client: SupabaseClient
  userId: string
  role: string
  view: PosView
}) {
  const [bootstrap, setBootstrap] = React.useState<PosBootstrap | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [query, setQuery] = React.useState("")
  const [category, setCategory] = React.useState("All")
  const canManage = ["Owner", "Manager"].includes(role)

  const refresh = React.useCallback(
    async (nextQuery = query, nextCategory = category) => {
      setLoading(true)
      setError(null)
      try {
        setBootstrap(await loadPosBootstrap(client, nextQuery, nextCategory))
      } catch (reason) {
        setError(errorMessage(reason))
      } finally {
        setLoading(false)
      }
    },
    [category, client, query]
  )

  React.useEffect(() => {
    let active = true
    void loadPosBootstrap(client, "", "All")
      .then((result) => {
        if (active) setBootstrap(result)
      })
      .catch((reason) => {
        if (active) setError(errorMessage(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [client])

  if (loading && !bootstrap) return <WorkspaceLoading />
  if (!bootstrap)
    return (
      <div className="p-4 lg:p-6">
        <Alert variant="destructive">
          <AlertTitle>POS workspace could not load</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    )

  if (view === "sales")
    return (
      <SalesWorkspace
        bootstrap={bootstrap}
        client={client}
        userId={userId}
        error={error}
        query={query}
        category={category}
        setQuery={setQuery}
        setCategory={setCategory}
        refresh={refresh}
      />
    )
  if (view === "inventory")
    return (
      <InventoryWorkspace
        bootstrap={bootstrap}
        client={client}
        canManage={canManage}
        refresh={() => refresh(query, category)}
      />
    )
  if (view === "orders")
    return <OrdersWorkspace client={client} canManage={canManage} />
  if (view === "operations")
    return (
      <OperationsWorkspace
        client={client}
        userId={userId}
        canManage={canManage}
      />
    )
  return (
    <SettingsWorkspace
      client={client}
      canManage={canManage}
      initial={bootstrap.settings}
      onSaved={(settings) =>
        setBootstrap((current) =>
          current ? { ...current, settings } : current
        )
      }
    />
  )
}

function SalesWorkspace({
  bootstrap,
  client,
  userId,
  error,
  query,
  category,
  setQuery,
  setCategory,
  refresh,
}: {
  bootstrap: PosBootstrap
  client: SupabaseClient
  userId: string
  error: string | null
  query: string
  category: string
  setQuery: (value: string) => void
  setCategory: (value: string) => void
  refresh: (query?: string, category?: string) => Promise<void>
}) {
  const [mode, setMode] = React.useState<OrderMode>("SALE")
  const [party, setParty] = React.useState("Walk-in")
  const [cart, setCart] = React.useState<Record<string, CartLine>>({})
  const [cartOpen, setCartOpen] = React.useState(false)
  const [tenderOpen, setTenderOpen] = React.useState(false)
  const [method, setMethod] = React.useState<PaymentMethod>("CASH")
  const [cash, setCash] = React.useState(0)
  const [mpesa, setMpesa] = React.useState(0)
  const [receipt, setReceipt] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null)
  const [completedOrder, setCompletedOrder] = React.useState<Record<
    string,
    unknown
  > | null>(null)
  const [online, setOnline] = React.useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  )
  const requestId = React.useRef(crypto.randomUUID())

  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    return () => {
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
    }
  }, [])

  React.useEffect(() => {
    if (!online) return
    void syncOfflineOrders(client, userId)
      .then((count) => {
        if (count > 0) void refresh(query, category)
      })
      .catch((reason) => setCheckoutError(errorMessage(reason)))
  }, [category, client, online, query, refresh, userId])
  const lines = React.useMemo(() => Object.values(cart), [cart])
  const totals = calculateCart(
    lines,
    mode,
    bootstrap.settings.taxMode,
    bootstrap.settings.taxRate
  )
  const categories = [
    "All",
    ...new Set(
      bootstrap.products.map((product) => product.category).filter(Boolean)
    ),
  ] as string[]

  const updateQuantity = (product: PosProduct, delta: number) => {
    setCart((current) => {
      const existing = current[product.sku]
      const quantity = nextQuantity(
        existing?.quantity ?? 0,
        delta,
        mode,
        product.onHand
      )
      if (quantity === 0) {
        const next = { ...current }
        delete next[product.sku]
        return next
      }
      return {
        ...current,
        [product.sku]: {
          product,
          quantity,
          discountRate: existing?.discountRate ?? 0,
        },
      }
    })
    requestId.current = crypto.randomUUID()
  }

  const openTender = () => {
    setMethod("CASH")
    setCash(totals.grandTotal)
    setMpesa(Math.ceil(totals.grandTotal))
    setCheckoutError(null)
    setCartOpen(false)
    setTenderOpen(true)
  }

  const checkout = async () => {
    const tenderError = validateTender({
      method,
      cash: method === "MPESA" ? 0 : cash,
      mpesa: method === "CASH" ? 0 : mpesa,
      grandTotal: totals.grandTotal,
      receipt,
      online,
    })
    if (tenderError) return setCheckoutError(tenderError)
    setPending(true)
    setCheckoutError(null)
    try {
      const input = {
        requestId: requestId.current,
        mode,
        party: party || (mode === "SALE" ? "Walk-in" : "Supplier"),
        lines,
        paymentMethod: method,
        cash: method === "MPESA" ? 0 : cash,
        mpesa: method === "CASH" ? 0 : mpesa,
        mpesaReceipt: receipt,
        mpesaPhone: phone,
      }
      if (!online) {
        await queueOfflineOrder({
          ...input,
          userId,
          createdAt: new Date().toISOString(),
        })
        setCompletedOrder({ id: "Offline", total_paid: totals.grandTotal })
        setTenderOpen(false)
        setCart({})
        requestId.current = crypto.randomUUID()
        return
      }
      const order = await createPosOrder(client, input)
      setCompletedOrder(order)
      setTenderOpen(false)
      setCart({})
      requestId.current = crypto.randomUUID()
      await refresh(query, category)
    } catch (reason) {
      setCheckoutError(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
            Counter
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">
            New transaction
          </h2>
          <p className="mt-1 text-muted-foreground">
            Search products, control stock and complete one protected order.
          </p>
        </div>
        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(value) => {
            if (!value) return
            setMode(value as OrderMode)
            setCart({})
          }}
          variant="outline"
        >
          <ToggleGroupItem value="SALE">Sale</ToggleGroupItem>
          <ToggleGroupItem value="PURCHASE">Purchase</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Catalog refresh failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void refresh(query, category)
          }}
        >
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search product, SKU or barcode"
            aria-label="Search products"
          />
          <Button type="submit" variant="outline">
            <SearchIcon data-icon="inline-start" />
            Search
          </Button>
        </form>
        <Select
          value={category}
          onValueChange={(value) => {
            setCategory(value)
            void refresh(query, value)
          }}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {categories.map((value) => (
                <SelectItem key={value} value={value}>
                  {value}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {bootstrap.products.map((product) => {
          const quantity = cart[product.sku]?.quantity ?? 0
          return (
            <Card key={product.sku} size="sm">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <Badge variant="outline">
                    {product.category || "General"}
                  </Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {product.onHand} available
                  </span>
                </div>
                <CardTitle>{product.name}</CardTitle>
                <CardDescription>{product.sku}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-end justify-between gap-4">
                <strong className="text-xl tabular-nums">
                  {money.format(
                    mode === "SALE" ? product.salesPrice : product.purchasePrice
                  )}
                </strong>
                {quantity ? (
                  <Badge variant="secondary">{quantity} in cart</Badge>
                ) : null}
              </CardContent>
              <CardFooter className="justify-end">
                <Button
                  size="sm"
                  onClick={() => updateQuantity(product, 1)}
                  disabled={mode === "SALE" && product.onHand <= quantity}
                >
                  <PlusIcon data-icon="inline-start" />
                  Add
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {!bootstrap.products.length ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No products found</EmptyTitle>
            <EmptyDescription>Try another search or category.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}

      {totals.itemCount ? (
        <Button
          className="fixed right-5 bottom-5 shadow-2xl"
          size="lg"
          onClick={() => setCartOpen(true)}
        >
          <ShoppingCartIcon data-icon="inline-start" />
          {totals.itemCount} items · {money.format(totals.grandTotal)}
        </Button>
      ) : null}

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>
              {mode === "SALE" ? "Current sale" : "Purchase / restock"}
            </SheetTitle>
            <SheetDescription>
              Review quantities and discounts before payment.
            </SheetDescription>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1 px-4">
            <div className="flex flex-col gap-3 pb-4">
              {lines.map((line) => (
                <Card key={line.product.sku} size="sm">
                  <CardHeader>
                    <CardTitle>{line.product.name}</CardTitle>
                    <CardDescription>
                      {money.format(
                        mode === "SALE"
                          ? line.product.salesPrice
                          : line.product.purchasePrice
                      )}{" "}
                      each
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-[auto_1fr] items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label={`Decrease ${line.product.name}`}
                        onClick={() => updateQuantity(line.product, -1)}
                      >
                        <MinusIcon />
                      </Button>
                      <strong className="min-w-8 text-center tabular-nums">
                        {line.quantity}
                      </strong>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label={`Increase ${line.product.name}`}
                        onClick={() => updateQuantity(line.product, 1)}
                      >
                        <PlusIcon />
                      </Button>
                    </div>
                    <Field>
                      <FieldLabel htmlFor={`discount-${line.product.sku}`}>
                        Discount %
                      </FieldLabel>
                      <Input
                        id={`discount-${line.product.sku}`}
                        type="number"
                        min="0"
                        max="100"
                        value={Math.round(line.discountRate * 100)}
                        onChange={(event) =>
                          setCart((current) => ({
                            ...current,
                            [line.product.sku]: {
                              ...line,
                              discountRate: Math.min(
                                1,
                                Math.max(0, Number(event.target.value) / 100)
                              ),
                            },
                          }))
                        }
                      />
                    </Field>
                  </CardContent>
                </Card>
              ))}
            </div>
          </ScrollArea>
          <div className="border-t p-4">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="text-right tabular-nums">
                {money.format(totals.subtotal)}
              </dd>
              <dt className="text-muted-foreground">Discount</dt>
              <dd className="text-right tabular-nums">
                −{money.format(totals.discount)}
              </dd>
              <dt className="text-muted-foreground">
                {bootstrap.settings.taxName}
              </dt>
              <dd className="text-right tabular-nums">
                {money.format(totals.tax)}
              </dd>
              <dt className="font-bold">Total</dt>
              <dd className="text-right text-lg font-bold tabular-nums">
                {money.format(totals.grandTotal)}
              </dd>
            </dl>
          </div>
          <SheetFooter>
            <Button
              size="lg"
              onClick={
                mode === "SALE"
                  ? openTender
                  : () => {
                      setMethod("CASH")
                      setCash(0)
                      setMpesa(0)
                      setReceipt("")
                      setCartOpen(false)
                      setTenderOpen(true)
                    }
              }
            >
              {mode === "SALE" ? "Continue to payment" : "Receive stock"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={tenderOpen} onOpenChange={setTenderOpen}>
        <SheetContent className="w-full sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {mode === "SALE" ? "Take payment" : "Confirm purchase"}
            </SheetTitle>
            <SheetDescription>
              Total due {money.format(totals.grandTotal)}.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-5 px-4">
            <Field>
              <FieldLabel>Customer or supplier</FieldLabel>
              <Input
                value={party}
                onChange={(event) => setParty(event.target.value)}
                list="party-options"
              />
              <datalist id="party-options">
                {(mode === "SALE"
                  ? bootstrap.customers
                  : bootstrap.vendors
                ).map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            </Field>
            {mode === "SALE" ? (
              <ToggleGroup
                type="single"
                value={method}
                onValueChange={(value) =>
                  value && setMethod(value as PaymentMethod)
                }
                variant="outline"
              >
                <ToggleGroupItem value="CASH">Cash</ToggleGroupItem>
                <ToggleGroupItem value="MPESA">M-PESA</ToggleGroupItem>
                <ToggleGroupItem value="SPLIT">Split</ToggleGroupItem>
              </ToggleGroup>
            ) : null}
            <FieldGroup>
              {method !== "MPESA" ? (
                <Field>
                  <FieldLabel htmlFor="cash-amount">Cash amount</FieldLabel>
                  <Input
                    id="cash-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={cash}
                    onChange={(event) => setCash(Number(event.target.value))}
                  />
                </Field>
              ) : null}
              {method !== "CASH" ? (
                <>
                  <Field>
                    <FieldLabel htmlFor="mpesa-amount">
                      M-PESA amount
                    </FieldLabel>
                    <Input
                      id="mpesa-amount"
                      type="number"
                      min="0"
                      step="1"
                      value={mpesa}
                      onChange={(event) => setMpesa(Number(event.target.value))}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="mpesa-phone">
                      Customer phone
                    </FieldLabel>
                    <Input
                      id="mpesa-phone"
                      inputMode="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="mpesa-receipt">
                      M-PESA receipt
                    </FieldLabel>
                    <Input
                      id="mpesa-receipt"
                      value={receipt}
                      onChange={(event) =>
                        setReceipt(event.target.value.toUpperCase())
                      }
                    />
                  </Field>
                </>
              ) : null}
            </FieldGroup>
            {checkoutError ? (
              <Alert variant="destructive">
                <AlertTitle>Checkout blocked</AlertTitle>
                <AlertDescription>{checkoutError}</AlertDescription>
              </Alert>
            ) : null}
            {!online ? (
              <Alert>
                <AlertTitle>Offline cash queue</AlertTitle>
                <AlertDescription>
                  Cash sales are stored on this device and sync in order when
                  the connection returns.
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
          <SheetFooter>
            <Button
              size="lg"
              disabled={
                pending || (!online && (mode !== "SALE" || method !== "CASH"))
              }
              onClick={() => void checkout()}
            >
              {pending
                ? "Saving order..."
                : mode === "SALE"
                  ? `Charge ${money.format(totals.grandTotal)}`
                  : `Receive ${money.format(totals.grandTotal)}`}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet
        open={Boolean(completedOrder)}
        onOpenChange={(open) => !open && setCompletedOrder(null)}
      >
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Order completed</SheetTitle>
            <SheetDescription>
              The database accepted the idempotent transaction.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4">
            <Card>
              <CardHeader>
                <CardDescription>Order</CardDescription>
                <CardTitle>#{String(completedOrder?.id ?? "Saved")}</CardTitle>
              </CardHeader>
              <CardContent className="text-3xl font-bold tabular-nums">
                {money.format(
                  Number(completedOrder?.total_paid ?? totals.grandTotal)
                )}
              </CardContent>
            </Card>
          </div>
          <SheetFooter>
            <Button onClick={() => setCompletedOrder(null)}>
              Start next order
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  )
}

function InventoryWorkspace({
  bootstrap,
  client,
  canManage,
  refresh,
}: {
  bootstrap: PosBootstrap
  client: SupabaseClient
  canManage: boolean
  refresh: () => Promise<void>
}) {
  const [open, setOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)
  const [form, setForm] = React.useState({
    sku: "",
    name: "",
    category: "General",
    subcategory: "",
    salesPrice: 0,
    purchasePrice: 0,
    openingStock: 0,
    taxCategory: "GENERAL",
    unitType: "EA",
    reorderLevel: 5,
    preferredVendor: "",
  })
  const lowStock = bootstrap.products.filter(
    (product) => product.onHand <= product.reorderLevel
  )
  const submit = async () => {
    if (!form.sku.trim() || !form.name.trim())
      return setError("SKU and product name are required.")
    setPending(true)
    setError(null)
    try {
      await addProduct(client, form)
      setOpen(false)
      await refresh()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
            Stock room
          </p>
          <h2 className="mt-2 text-3xl font-bold">Inventory</h2>
          <p className="mt-1 text-muted-foreground">
            {bootstrap.totalProducts.toLocaleString()} products ·{" "}
            {lowStock.length} need attention
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setOpen(true)}>
            <PackagePlusIcon data-icon="inline-start" />
            Add product
          </Button>
        ) : null}
      </div>
      <Card>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>On hand</TableHead>
                  <TableHead>Reorder level</TableHead>
                  <TableHead className="text-right">Selling price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bootstrap.products.map((product) => (
                  <TableRow key={product.sku}>
                    <TableCell>
                      <div className="font-medium">{product.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {product.sku}
                      </div>
                    </TableCell>
                    <TableCell>{product.category || "General"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          product.onHand <= product.reorderLevel
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {product.onHand}
                      </Badge>
                    </TableCell>
                    <TableCell>{product.reorderLevel}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money.format(product.salesPrice)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Add product</SheetTitle>
            <SheetDescription>
              Create a tenant-scoped catalog and opening-stock record.
            </SheetDescription>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1 px-4">
            <FieldGroup>
              {Object.entries({
                sku: "SKU or barcode",
                name: "Product name",
                category: "Category",
                subcategory: "Subcategory",
                salesPrice: "Selling price",
                purchasePrice: "Purchase price",
                openingStock: "Opening stock",
                reorderLevel: "Reorder level",
                preferredVendor: "Preferred vendor",
              }).map(([key, label]) => (
                <Field key={key}>
                  <FieldLabel htmlFor={`product-${key}`}>{label}</FieldLabel>
                  <Input
                    id={`product-${key}`}
                    type={
                      [
                        "salesPrice",
                        "purchasePrice",
                        "openingStock",
                        "reorderLevel",
                      ].includes(key)
                        ? "number"
                        : "text"
                    }
                    min="0"
                    value={String(form[key as keyof typeof form])}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        [key]: [
                          "salesPrice",
                          "purchasePrice",
                          "openingStock",
                          "reorderLevel",
                        ].includes(key)
                          ? Number(event.target.value)
                          : event.target.value,
                      }))
                    }
                  />
                </Field>
              ))}
            </FieldGroup>
            {error ? (
              <Alert variant="destructive" className="mt-4">
                <AlertTitle>Product could not be saved</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </ScrollArea>
          <SheetFooter>
            <Button disabled={pending} onClick={() => void submit()}>
              {pending ? "Saving..." : "Save product"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  )
}

function OrdersWorkspace({
  client,
  canManage,
}: {
  client: SupabaseClient
  canManage: boolean
}) {
  const [rows, setRows] = React.useState<PosOrder[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [acting, setActing] = React.useState<number | null>(null)
  const [actionTarget, setActionTarget] = React.useState<{
    order: PosOrder
    status: "Refund" | "Void"
  } | null>(null)
  const [reversal, setReversal] = React.useState("")
  const refresh = React.useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await loadOrders(client, page)
      setRows(result.rows)
      setTotal(result.total)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setLoading(false)
    }
  }, [client, page])
  React.useEffect(() => {
    let active = true
    void loadOrders(client, page)
      .then((result) => {
        if (!active) return
        setRows(result.rows)
        setTotal(result.total)
      })
      .catch((reason) => {
        if (active) setError(errorMessage(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [client, page])
  const action = async () => {
    if (!actionTarget) return
    const { order, status } = actionTarget
    const needsReversal =
      ["MPESA", "SPLIT"].includes(order.paymentMethod) &&
      order.paymentStatus === "CONFIRMED"
    const normalized = reversal.trim().toUpperCase()
    if (needsReversal && !normalized.match(/^[A-Z0-9-]{8,40}$/))
      return setError("A valid provider reversal reference is required.")
    setActing(order.id)
    try {
      await updateOrderStatus(
        client,
        order,
        status,
        needsReversal ? normalized : undefined
      )
      setActionTarget(null)
      setReversal("")
      await refresh()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setActing(null)
    }
  }
  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div>
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
          Ledger
        </p>
        <h2 className="mt-2 text-3xl font-bold">Orders</h2>
        <p className="mt-1 text-muted-foreground">
          Tenant-scoped sales and purchases with controlled inventory
          adjustments.
        </p>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Order request failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {loading ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : (
        <Card>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Total</TableHead>
                    {canManage ? (
                      <TableHead className="text-right">Actions</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>
                        <div className="font-medium">#{order.id}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(order.orderOn).toLocaleString("en-KE")}
                        </div>
                      </TableCell>
                      <TableCell>{order.party}</TableCell>
                      <TableCell>
                        {order.paymentMethod}
                        <div className="text-xs text-muted-foreground">
                          {order.paymentStatus}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            order.status === "Paid"
                              ? "secondary"
                              : order.status === "Void"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {order.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {money.format(order.totalPaid)}
                      </TableCell>
                      {canManage ? (
                        <TableCell>
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                acting === order.id ||
                                ["Void", "Refund"].includes(order.status)
                              }
                              onClick={() => {
                                setError(null)
                                setReversal("")
                                setActionTarget({ order, status: "Refund" })
                              }}
                            >
                              Refund
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={
                                acting === order.id ||
                                ["Void", "Refund"].includes(order.status)
                              }
                              onClick={() => {
                                setError(null)
                                setReversal("")
                                setActionTarget({ order, status: "Void" })
                              }}
                            >
                              Void
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
          <CardFooter className="justify-between">
            <span className="text-sm text-muted-foreground">
              Page {page + 1} of {Math.max(1, Math.ceil(total / 40))}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage((value) => value - 1)}
              >
                <ChevronLeftIcon data-icon="inline-start" />
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={(page + 1) * 40 >= total}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
                <ChevronRightIcon data-icon="inline-end" />
              </Button>
            </div>
          </CardFooter>
        </Card>
      )}
      <Sheet
        open={Boolean(actionTarget)}
        onOpenChange={(open) => !open && setActionTarget(null)}
      >
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>
              {actionTarget?.status} order #{actionTarget?.order.id}
            </SheetTitle>
            <SheetDescription>
              This protected action adjusts inventory and cannot be treated as a
              cosmetic status change.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            {actionTarget &&
            ["MPESA", "SPLIT"].includes(actionTarget.order.paymentMethod) &&
            actionTarget.order.paymentStatus === "CONFIRMED" ? (
              <Field>
                <FieldLabel htmlFor="reversal-reference">
                  Provider reversal reference
                </FieldLabel>
                <Input
                  id="reversal-reference"
                  value={reversal}
                  onChange={(event) =>
                    setReversal(event.target.value.toUpperCase())
                  }
                />
              </Field>
            ) : null}
            {error ? (
              <Alert variant="destructive">
                <AlertTitle>Action blocked</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <SheetFooter>
            <Button
              variant={
                actionTarget?.status === "Void" ? "destructive" : "default"
              }
              disabled={acting === actionTarget?.order.id}
              onClick={() => void action()}
            >
              Confirm {actionTarget?.status.toLowerCase()}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  )
}

function OperationsWorkspace({
  client,
  userId,
  canManage,
}: {
  client: SupabaseClient
  userId: string
  canManage: boolean
}) {
  const [data, setData] = React.useState<OwnerOperations | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  React.useEffect(() => {
    void loadOwnerOperations(client, userId, canManage)
      .then(setData)
      .catch((reason) => setError(errorMessage(reason)))
  }, [canManage, client, userId])
  if (error)
    return (
      <div className="p-4 lg:p-6">
        <Alert variant="destructive">
          <AlertTitle>Operations could not load</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </div>
    )
  if (!data) return <WorkspaceLoading />
  const metrics: [string, unknown][] = [
    ["Sales", data.report.sales],
    ["M-PESA", data.report.mpesa],
    ["Cash", data.report.cash],
    ["Low stock", data.report.low_stock],
  ]
  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div>
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
          Control room
        </p>
        <h2 className="mt-2 text-3xl font-bold">Operations</h2>
        <p className="mt-1 text-muted-foreground">
          Today’s trading position, shift and supplier controls.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value]) => (
          <Card key={label as string}>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {label === "Low stock"
                  ? String(value ?? 0)
                  : money.format(Number(value ?? 0))}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Cashier shift</CardTitle>
            <CardDescription>
              {data.shift
                ? "An authenticated shift is open."
                : "No shift is currently open."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.shift ? (
              <Badge variant="secondary">OPEN</Badge>
            ) : (
              <Badge variant="outline">CLOSED</Badge>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Supplier orders</CardTitle>
            <CardDescription>
              {data.supplierOrders.length} recent purchase orders
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.supplierOrders.length ? (
              data.supplierOrders.map((order) => (
                <div
                  key={String(order.id)}
                  className="flex justify-between gap-3 border-b py-3 last:border-0"
                >
                  <span>
                    #{String(order.id)} · {String(order.vendor_name)}
                  </span>
                  <Badge variant="outline">{String(order.status)}</Badge>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">
                No supplier orders prepared.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Pending M-PESA</CardTitle>
            <CardDescription>
              Manual receipts that still need provider reconciliation.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-3xl font-bold tabular-nums">
            {data.pendingMpesa.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Expiry tracking</CardTitle>
            <CardDescription>
              Recorded batches with remaining stock.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-3xl font-bold tabular-nums">
            {data.expiringBatches.length}
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

function SettingsWorkspace({
  client,
  canManage,
  initial,
  onSaved,
}: {
  client: SupabaseClient
  canManage: boolean
  initial: KenyaSettings
  onSaved: (settings: KenyaSettings) => void
}) {
  const [settings, setSettings] = React.useState(initial)
  const [pending, setPending] = React.useState(false)
  const [message, setMessage] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const save = async () => {
    setPending(true)
    setError(null)
    setMessage(null)
    try {
      const result = await updateKenyaSettings(client, settings)
      setSettings(result)
      onSaved(result)
      setMessage("Kenya settings saved.")
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setPending(false)
    }
  }
  if (!canManage)
    return (
      <div className="p-4 lg:p-6">
        <Alert>
          <AlertTitle>Manager access required</AlertTitle>
          <AlertDescription>
            Only an owner or manager can change payment and tax settings.
          </AlertDescription>
        </Alert>
      </div>
    )
  return (
    <section className="flex flex-col gap-5 p-4 lg:p-6">
      <div>
        <p className="text-xs font-bold tracking-[0.16em] text-primary uppercase">
          Configuration
        </p>
        <h2 className="mt-2 text-3xl font-bold">POS settings</h2>
        <p className="mt-1 text-muted-foreground">
          Store identity, Kenya tax mode and payment configuration.
        </p>
      </div>
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>Retail workspace</CardTitle>
          <CardDescription>Changes apply to this shop only.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="store-name">Store name</FieldLabel>
              <Input
                id="store-name"
                value={settings.storeName}
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    storeName: event.target.value,
                  }))
                }
              />
            </Field>
            <Field>
              <FieldLabel>Tax mode</FieldLabel>
              <Select
                value={settings.taxMode}
                onValueChange={(value) =>
                  setSettings((current) => ({
                    ...current,
                    taxMode: value as KenyaSettings["taxMode"],
                  }))
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="NON_VAT">Non-VAT</SelectItem>
                    <SelectItem value="VAT_INCLUSIVE">VAT inclusive</SelectItem>
                    <SelectItem value="VAT_EXCLUSIVE">VAT exclusive</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="owner-phone">Owner phone</FieldLabel>
              <Input
                id="owner-phone"
                inputMode="tel"
                value={settings.ownerPhone}
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    ownerPhone: event.target.value,
                  }))
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mpesa-code">M-PESA shortcode</FieldLabel>
              <Input
                id="mpesa-code"
                value={settings.mpesaShortcode}
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    mpesaShortcode: event.target.value,
                  }))
                }
              />
            </Field>
            <Field orientation="horizontal">
              <Switch
                id="require-shift"
                checked={settings.requireShift}
                onCheckedChange={(checked) =>
                  setSettings((current) => ({
                    ...current,
                    requireShift: checked,
                  }))
                }
              />
              <FieldLabel htmlFor="require-shift">
                Require cashier shifts
              </FieldLabel>
            </Field>
          </FieldGroup>
          {error ? (
            <Alert variant="destructive" className="mt-4">
              <AlertTitle>Settings not saved</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {message ? (
            <Alert className="mt-4">
              <AlertTitle>{message}</AlertTitle>
            </Alert>
          ) : null}
        </CardContent>
        <CardFooter className="justify-end">
          <Button disabled={pending} onClick={() => void save()}>
            <SlidersHorizontalIcon data-icon="inline-start" />
            {pending ? "Saving..." : "Save settings"}
          </Button>
        </CardFooter>
      </Card>
    </section>
  )
}
