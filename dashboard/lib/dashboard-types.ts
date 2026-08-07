export type DashboardMode = "admin" | "shop"

export type SessionContext = {
  is_platform_admin?: boolean
  subscription_active?: boolean
  subscription_plan?: string | null
  subscription_ends_at?: string | null
  shop_name?: string | null
  name?: string | null
  role?: string | null
}

export type Metric = {
  label: string
  value: string
  detail: string
  tone?: "default" | "warning" | "critical"
}

export type TrendPoint = {
  date: string
  cash: number
  mpesa: number
  total: number
}

export type DistributionPoint = {
  label: string
  value: number
  fill: string
}

export type ShopRow = {
  id: string
  name: string
  owner: string
  plan: string
  status: string
  products: number
  endsAt: string | null
}

export type SaleRow = {
  id: string
  customer: string
  total: number
  payment: string
  status: string
  date: string
}

export type DashboardData = {
  mode: DashboardMode
  title: string
  subtitle: string
  userName: string
  userEmail: string
  role: string
  shopName: string
  plan: string | null
  subscriptionEndsAt: string | null
  metrics: Metric[]
  trend: TrendPoint[]
  distribution: DistributionPoint[]
  shops: ShopRow[]
  sales: SaleRow[]
  alerts: { title: string; description: string; severity: "info" | "warning" }[]
}
