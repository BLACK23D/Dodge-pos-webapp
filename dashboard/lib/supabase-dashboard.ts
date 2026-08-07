import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js"

import type {
  DashboardData,
  DistributionPoint,
  SaleRow,
  SessionContext,
  ShopRow,
  TrendPoint,
} from "@/lib/dashboard-types"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? ""
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ""

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export function createDashboardClient() {
  if (!isSupabaseConfigured) return null
  return createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
}

const money = (value: number) =>
  new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(value)

const safeNumber = (value: unknown) => {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

function effectiveStatus(row: Record<string, unknown>) {
  const status = String(row.status ?? "PENDING").toUpperCase()
  const endsAt = row.ends_at ? new Date(String(row.ends_at)).getTime() : 0
  return status === "ACTIVE" && endsAt > 0 && endsAt <= Date.now()
    ? "EXPIRED"
    : status
}

function buildTrend(rows: Record<string, unknown>[]): TrendPoint[] {
  const days = new Map<string, TrendPoint>()
  for (let offset = 29; offset >= 0; offset -= 1) {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - offset)
    const key = date.toISOString().slice(0, 10)
    days.set(key, { date: key, cash: 0, mpesa: 0, total: 0 })
  }
  for (const row of rows) {
    if (String(row.type ?? "").toUpperCase() !== "SALE") continue
    if (String(row.status ?? "").toUpperCase() !== "PAID") continue
    const date = String(row.order_on ?? "").slice(0, 10)
    const point = days.get(date)
    if (!point) continue
    const total = safeNumber(row.total_paid)
    const method = String(row.payment_method ?? "CASH").toUpperCase()
    point.total += total
    if (method === "MPESA") point.mpesa += total
    else if (method === "SPLIT") {
      point.cash += safeNumber(row.cash_amount)
      point.mpesa += safeNumber(row.mpesa_amount)
    } else point.cash += total
  }
  return [...days.values()]
}

export async function loadSessionContext(client: SupabaseClient) {
  const { data, error } = await client.rpc("posinv_get_session_context")
  if (error) throw error
  return (data ?? {}) as SessionContext
}

async function loadAdminData(
  client: SupabaseClient,
  user: User,
  context: SessionContext
): Promise<DashboardData> {
  const { data, error } = await client.rpc("posinv_admin_list_shops", {
    p_query: "",
    p_limit: 100,
    p_offset: 0,
  })
  if (error) throw error
  const response = (data ?? {}) as {
    rows?: Record<string, unknown>[]
    summary?: Record<string, unknown>
    total?: number
  }
  const rows = Array.isArray(response) ? response : (response.rows ?? [])
  const summary = Array.isArray(response) ? {} : (response.summary ?? {})
  const shops: ShopRow[] = rows.map((row) => ({
    id: String(row.id ?? ""),
    name: String(row.name ?? "Unnamed shop"),
    owner: String(row.owner_email ?? "No owner email"),
    plan: String(row.plan ?? "No plan"),
    status: effectiveStatus(row),
    products: safeNumber(row.products),
    endsAt: row.ends_at ? String(row.ends_at) : null,
  }))
  const statusCounts = shops.reduce<Record<string, number>>((counts, shop) => {
    counts[shop.status] = (counts[shop.status] ?? 0) + 1
    return counts
  }, {})
  const total = safeNumber(response.total || summary.shops || shops.length)
  const active = safeNumber(summary.active || statusCounts.ACTIVE)
  const dueSoon = safeNumber(summary.due_soon)
  const suspended = safeNumber(summary.suspended || statusCounts.SUSPENDED)
  const distribution: DistributionPoint[] = [
    { label: "Active", value: active, fill: "var(--chart-1)" },
    { label: "Due soon", value: dueSoon, fill: "var(--chart-3)" },
    { label: "Suspended", value: suspended, fill: "var(--chart-4)" },
    {
      label: "Other",
      value: Math.max(0, total - active - suspended),
      fill: "var(--chart-5)",
    },
  ]

  return {
    mode: "admin",
    title: "Platform overview",
    subtitle:
      "Shop access, subscriptions and onboarding health across Dodge POS.",
    userName:
      context.name || user.user_metadata?.name || "Platform administrator",
    userEmail: user.email ?? "",
    role: "Platform admin",
    shopName: "Dodge POS network",
    plan: null,
    subscriptionEndsAt: null,
    metrics: [
      {
        label: "Registered shops",
        value: total.toLocaleString("en-KE"),
        detail: "All provisioned tenant workspaces",
      },
      {
        label: "Active access",
        value: active.toLocaleString("en-KE"),
        detail: "Subscriptions currently active",
      },
      {
        label: "Due within 7 days",
        value: dueSoon.toLocaleString("en-KE"),
        detail: "Renewals requiring follow-up",
        tone: dueSoon ? "warning" : "default",
      },
      {
        label: "Suspended",
        value: suspended.toLocaleString("en-KE"),
        detail: "Accounts without active selling access",
        tone: suspended ? "critical" : "default",
      },
    ],
    trend: [],
    distribution,
    shops,
    sales: [],
    alerts: [
      ...(dueSoon
        ? [
            {
              title: "Renewals need attention",
              description: `${dueSoon} shop${dueSoon === 1 ? "" : "s"} reach the end of access within seven days.`,
              severity: "warning" as const,
            },
          ]
        : []),
      {
        title: "Tenant boundaries active",
        description:
          "Operational data stays behind each shop's Supabase RLS policies.",
        severity: "info",
      },
    ],
  }
}

async function loadShopData(
  client: SupabaseClient,
  user: User,
  context: SessionContext
): Promise<DashboardData> {
  const start = new Date()
  start.setDate(start.getDate() - 30)
  const [reportResult, ordersResult] = await Promise.all([
    client.rpc("posinv_owner_daily_report"),
    client
      .from("posinv_orders")
      .select(
        "id,party,total_paid,payment_method,payment_status,status,type,order_on,cash_amount,mpesa_amount"
      )
      .gte("order_on", start.toISOString())
      .order("order_on", { ascending: false })
      .limit(500),
  ])
  if (reportResult.error) throw reportResult.error
  if (ordersResult.error) throw ordersResult.error
  const report = (reportResult.data ?? {}) as Record<string, unknown>
  const orders = (ordersResult.data ?? []) as Record<string, unknown>[]
  const trend = buildTrend(orders)
  const sales: SaleRow[] = orders
    .filter((row) => String(row.type ?? "").toUpperCase() === "SALE")
    .slice(0, 12)
    .map((row) => ({
      id: String(row.id ?? ""),
      customer: String(row.party || "Walk-in customer"),
      total: safeNumber(row.total_paid),
      payment: String(row.payment_method || "CASH").toUpperCase(),
      status: String(
        row.payment_status || row.status || "PENDING"
      ).toUpperCase(),
      date: String(row.order_on ?? ""),
    }))
  const monthTotal = trend.reduce((sum, day) => sum + day.total, 0)
  const monthOrders = orders.filter(
    (row) =>
      String(row.type ?? "").toUpperCase() === "SALE" &&
      String(row.status ?? "").toUpperCase() === "PAID"
  ).length
  const cash = safeNumber(report.cash)
  const mpesa = safeNumber(report.mpesa)
  const lowStock = safeNumber(report.low_stock)
  const pending =
    safeNumber(report.pending_mpesa) + safeNumber(report.pending_etims)

  return {
    mode: "shop",
    title: "Business overview",
    subtitle:
      "Sales, payment mix and action items from your protected shop workspace.",
    userName: context.name || user.user_metadata?.name || "Shop user",
    userEmail: user.email ?? "",
    role: context.role || "Staff",
    shopName: context.shop_name || "Your shop",
    plan: context.subscription_plan || null,
    subscriptionEndsAt: context.subscription_ends_at || null,
    metrics: [
      {
        label: "Sales today",
        value: money(safeNumber(report.sales)),
        detail: `${safeNumber(report.orders).toLocaleString("en-KE")} paid orders today`,
      },
      {
        label: "Last 30 days",
        value: money(monthTotal),
        detail: `${monthOrders.toLocaleString("en-KE")} paid sales in the chart window`,
      },
      {
        label: "Low-stock items",
        value: lowStock.toLocaleString("en-KE"),
        detail: "Products at or below their configured threshold",
        tone: lowStock ? "warning" : "default",
      },
      {
        label: "Reconciliation queue",
        value: pending.toLocaleString("en-KE"),
        detail: "Pending M-PESA and eTIMS attention",
        tone: pending ? "critical" : "default",
      },
    ],
    trend,
    distribution: [
      { label: "Cash", value: cash, fill: "var(--chart-1)" },
      { label: "M-PESA", value: mpesa, fill: "var(--chart-2)" },
    ],
    shops: [],
    sales,
    alerts: [
      ...(lowStock
        ? [
            {
              title: "Restocking required",
              description: `${lowStock} product${lowStock === 1 ? " is" : "s are"} at or below the low-stock threshold.`,
              severity: "warning" as const,
            },
          ]
        : []),
      ...(pending
        ? [
            {
              title: "Transactions need review",
              description: `${pending} payment or tax submission item${pending === 1 ? "" : "s"} remain unresolved.`,
              severity: "warning" as const,
            },
          ]
        : []),
      {
        title: "Shop workspace protected",
        description:
          "Dashboard reads use your current Supabase session and existing tenant policies.",
        severity: "info",
      },
    ],
  }
}

export async function loadDashboardData(client: SupabaseClient, user: User) {
  const context = await loadSessionContext(client)
  if (!context.is_platform_admin && context.subscription_active !== true) {
    const error = new Error("SUBSCRIPTION_INACTIVE")
    ;(error as Error & { context?: SessionContext }).context = context
    throw error
  }
  return context.is_platform_admin
    ? loadAdminData(client, user, context)
    : loadShopData(client, user, context)
}

export function createPreviewDashboard(): DashboardData {
  const trend = buildTrend(
    Array.from({ length: 72 }, (_, index) => {
      const date = new Date()
      date.setDate(date.getDate() - (index % 30))
      const mpesa = index % 3 === 0
      return {
        id: index + 1,
        order_on: date.toISOString(),
        type: "SALE",
        status: "PAID",
        payment_method: mpesa ? "MPESA" : "CASH",
        total_paid: 380 + ((index * 137) % 2900),
      }
    })
  )
  return {
    mode: "shop",
    title: "Business overview",
    subtitle:
      "Sales, payment mix and action items from your protected shop workspace.",
    userName: "Amina Kamau",
    userEmail: "owner@example.com",
    role: "Owner",
    shopName: "Karibu Retail",
    plan: "MONTHLY",
    subscriptionEndsAt: new Date(Date.now() + 18 * 86400000).toISOString(),
    metrics: [
      {
        label: "Sales today",
        value: "KSh 18,420",
        detail: "31 paid orders today",
      },
      {
        label: "Last 30 days",
        value: money(trend.reduce((sum, item) => sum + item.total, 0)),
        detail: "72 paid sales in the chart window",
      },
      {
        label: "Low-stock items",
        value: "8",
        detail: "Products at or below their threshold",
        tone: "warning",
      },
      {
        label: "Reconciliation queue",
        value: "3",
        detail: "Pending payment and tax attention",
        tone: "critical",
      },
    ],
    trend,
    distribution: [
      { label: "Cash", value: 10420, fill: "var(--chart-1)" },
      { label: "M-PESA", value: 8000, fill: "var(--chart-2)" },
    ],
    shops: [],
    sales: [
      {
        id: "4891",
        customer: "Walk-in customer",
        total: 1320,
        payment: "MPESA",
        status: "PAID",
        date: new Date().toISOString(),
      },
      {
        id: "4890",
        customer: "Njeri W.",
        total: 2840,
        payment: "CASH",
        status: "PAID",
        date: new Date(Date.now() - 900000).toISOString(),
      },
      {
        id: "4889",
        customer: "Walk-in customer",
        total: 760,
        payment: "SPLIT",
        status: "PAID",
        date: new Date(Date.now() - 1800000).toISOString(),
      },
      {
        id: "4888",
        customer: "Otieno Hardware",
        total: 4380,
        payment: "MPESA",
        status: "PENDING",
        date: new Date(Date.now() - 3600000).toISOString(),
      },
      {
        id: "4887",
        customer: "Walk-in customer",
        total: 520,
        payment: "CASH",
        status: "PAID",
        date: new Date(Date.now() - 5400000).toISOString(),
      },
    ],
    alerts: [
      {
        title: "Restocking required",
        description:
          "Eight products are at or below their configured threshold.",
        severity: "warning",
      },
      {
        title: "Transactions need review",
        description: "Three payment or tax-submission items remain unresolved.",
        severity: "warning",
      },
      {
        title: "Preview data",
        description:
          "Connect the Supabase public environment variables to load a real authenticated shop.",
        severity: "info",
      },
    ],
  }
}
