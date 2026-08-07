import type { SupabaseClient } from "@supabase/supabase-js"

import type {
  CartLine,
  OrderMode,
  PaymentMethod,
  PosProduct,
  TaxMode,
} from "@/lib/pos-domain"
import type { ShopRow } from "@/lib/dashboard-types"

export type KenyaSettings = {
  storeName: string
  taxMode: TaxMode
  taxRate: number
  taxName: string
  defaultLanguage: string
  storeProfile: string
  ownerPhone: string
  requireShift: boolean
  mpesaShortcode: string
  mpesaShortcodeType: string
}

export type PosBootstrap = {
  products: PosProduct[]
  customers: string[]
  vendors: string[]
  settings: KenyaSettings
  totalProducts: number
}

export type PosOrder = {
  id: number
  orderOn: string
  type: OrderMode
  status: string
  party: string
  totalPaid: number
  paymentMethod: PaymentMethod
  paymentStatus: string
  etimsStatus: string
  mpesaReceipt: string | null
}

export type OwnerOperations = {
  report: Record<string, unknown>
  shift: Record<string, unknown> | null
  supplierOrders: Record<string, unknown>[]
  expiringBatches: Record<string, unknown>[]
  pendingMpesa: Record<string, unknown>[]
}

export async function loadAdminShopPage(
  client: SupabaseClient,
  query: string,
  page: number,
  pageSize = 50
) {
  const { data, error } = await client.rpc("posinv_admin_list_shops", {
    p_query: query.trim(),
    p_limit: pageSize,
    p_offset: page * pageSize,
  })
  if (error) throw error
  const response = asRecord(data)
  const source = Array.isArray(data)
    ? data
    : Array.isArray(response.rows)
      ? response.rows
      : []
  const rows: ShopRow[] = source.map((value) => {
    const row = asRecord(value)
    const status = stringValue(row.status, "PENDING")
    const expired =
      row.ends_at && new Date(String(row.ends_at)).getTime() <= Date.now()
    return {
      id: stringValue(row.id),
      name: stringValue(row.name, "Unnamed shop"),
      owner: stringValue(row.owner_email, "No owner email"),
      plan: stringValue(row.plan, "No plan"),
      status: expired && status === "ACTIVE" ? "EXPIRED" : status,
      products: numberValue(row.products),
      endsAt: row.ends_at ? String(row.ends_at) : null,
    }
  })
  return { rows, total: numberValue(response.total, rows.length) }
}

export async function provisionShop(
  client: SupabaseClient,
  body: Record<string, unknown>
) {
  const { data, error } = await client.functions.invoke(
    "admin-provision-shop",
    { body }
  )
  if (error) {
    let message = error.message || "Shop request failed."
    try {
      const payload = await error.context.json()
      if (payload?.error) message = String(payload.error)
    } catch {
      // The edge client may not expose a JSON response for network failures.
    }
    throw new Error(message)
  }
  return data
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {}

const numberValue = (value: unknown, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const stringValue = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback

function mapProduct(value: unknown): PosProduct {
  const row = asRecord(value)
  return {
    sku: stringValue(row.sku),
    barcode: stringValue(row.barcode) || null,
    name: stringValue(row.name, "Unnamed product"),
    category: stringValue(row.category) || null,
    subcategory: stringValue(row.subcategory) || null,
    salesPrice: numberValue(row.sales_price),
    purchasePrice: numberValue(row.purchase_price),
    imageUrl: stringValue(row.resolved_image_url || row.image_url) || null,
    taxCategory: stringValue(row.tax_category) || null,
    unitType: stringValue(row.unit_type) || null,
    reorderLevel: numberValue(row.reorder_level),
    preferredVendor: stringValue(row.preferred_vendor) || null,
    onHand: numberValue(row.on_hand),
  }
}

function mapSettings(value: unknown): KenyaSettings {
  const row = asRecord(value)
  const mode = stringValue(row.tax_mode, "NON_VAT")
  return {
    storeName: stringValue(row.store_name, "Dodge POS"),
    taxMode: ["NON_VAT", "VAT_INCLUSIVE", "VAT_EXCLUSIVE"].includes(mode)
      ? (mode as TaxMode)
      : "NON_VAT",
    taxRate: numberValue(row.general_vat_rate),
    taxName: stringValue(row.tax_name, "VAT"),
    defaultLanguage: stringValue(row.default_language, "en"),
    storeProfile: stringValue(row.store_profile, "GENERAL"),
    ownerPhone: stringValue(row.owner_phone),
    requireShift: Boolean(row.require_shift),
    mpesaShortcode: stringValue(row.mpesa_shortcode),
    mpesaShortcodeType: stringValue(row.mpesa_shortcode_type, "TILL"),
  }
}

export async function loadPosBootstrap(
  client: SupabaseClient,
  query = "",
  category = "All"
): Promise<PosBootstrap> {
  const [settingsResult, catalogResult, customersResult, vendorsResult] =
    await Promise.all([
      client.rpc("posinv_get_kenya_settings"),
      client.rpc("posinv_get_catalog_page", {
        p_query: query.trim() || null,
        p_category: category === "All" ? null : category,
        p_subcategory: null,
        p_after_name: null,
        p_after_sku: null,
        p_limit: 120,
      }),
      client.from("posinv_customers").select("name").order("name").limit(1000),
      client.from("posinv_vendors").select("name").order("name").limit(1000),
    ])

  const error =
    settingsResult.error ||
    catalogResult.error ||
    customersResult.error ||
    vendorsResult.error
  if (error) throw error

  const catalog = asRecord(catalogResult.data)
  const rows = Array.isArray(catalog.products) ? catalog.products : []
  return {
    products: rows.map(mapProduct).filter((product) => product.sku),
    customers: (customersResult.data ?? []).map((row) => row.name),
    vendors: (vendorsResult.data ?? []).map((row) => row.name),
    settings: mapSettings(settingsResult.data),
    totalProducts: numberValue(catalog.total, rows.length),
  }
}

export type CreateOrderInput = {
  requestId: string
  mode: OrderMode
  party: string
  lines: CartLine[]
  paymentMethod: PaymentMethod
  cash: number
  mpesa: number
  mpesaReceipt?: string
  mpesaPhone?: string
}

export async function createPosOrder(
  client: SupabaseClient,
  input: CreateOrderInput
) {
  const { data, error } = await client
    .rpc("posinv_create_order_ke", {
      p_request_id: input.requestId,
      p_type: input.mode,
      p_party: input.party,
      p_items: input.lines.map((line) => ({
        sku: line.product.sku,
        qty: line.quantity,
        disc_pct: line.discountRate,
      })),
      p_payment_method: input.paymentMethod,
      p_cash_amount: input.cash,
      p_mpesa_amount: input.mpesa,
      p_mpesa_receipt: input.mpesaReceipt?.trim() || null,
      p_mpesa_phone: input.mpesaPhone?.trim() || null,
    })
    .single()
  if (error) throw error
  return asRecord(data)
}

export async function loadOrders(
  client: SupabaseClient,
  page = 0,
  pageSize = 40
) {
  const from = page * pageSize
  const { data, error, count } = await client
    .from("posinv_orders")
    .select(
      "id,order_on,type,status,party,total_paid,payment_method,payment_status,etims_status,mpesa_receipt",
      { count: "exact" }
    )
    .order("order_on", { ascending: false })
    .range(from, from + pageSize - 1)
  if (error) throw error
  return {
    rows: (data ?? []).map((row) => ({
      id: Number(row.id),
      orderOn: row.order_on,
      type: row.type as OrderMode,
      status: row.status,
      party: row.party || "Walk-in",
      totalPaid: numberValue(row.total_paid),
      paymentMethod: row.payment_method as PaymentMethod,
      paymentStatus: row.payment_status,
      etimsStatus: row.etims_status,
      mpesaReceipt: row.mpesa_receipt,
    })) satisfies PosOrder[],
    total: Number(count || 0),
  }
}

export async function updateOrderStatus(
  client: SupabaseClient,
  order: PosOrder,
  status: "Refund" | "Void",
  reversalReference?: string
) {
  const needsReversal =
    ["MPESA", "SPLIT"].includes(order.paymentMethod) &&
    order.paymentStatus === "CONFIRMED"
  const result = needsReversal
    ? await client.rpc("posinv_confirm_external_reversal", {
        p_order_id: order.id,
        p_status: status,
        p_reversal_reference: reversalReference,
      })
    : await client.rpc("posinv_set_order_status", {
        p_order_id: order.id,
        p_status: status,
      })
  if (result.error) throw result.error
}

export async function addProduct(
  client: SupabaseClient,
  product: {
    sku: string
    name: string
    category: string
    subcategory: string
    salesPrice: number
    purchasePrice: number
    openingStock: number
    taxCategory: string
    unitType: string
    reorderLevel: number
    preferredVendor?: string
  }
) {
  const { data, error } = await client.rpc("posinv_add_product_ke", {
    p_sku: product.sku,
    p_name: product.name,
    p_category: product.category,
    p_subcategory: product.subcategory,
    p_sales_price: product.salesPrice,
    p_purchase_price: product.purchasePrice,
    p_opening_stock: product.openingStock,
    p_image_url: null,
    p_tax_category: product.taxCategory,
    p_unit_type: product.unitType,
    p_reorder_level: product.reorderLevel,
    p_preferred_vendor: product.preferredVendor || null,
    p_batch_tracked: false,
    p_expiry_tracked: false,
  })
  if (error) throw error
  return String(data)
}

export async function loadOwnerOperations(
  client: SupabaseClient,
  userId: string,
  canManage: boolean
): Promise<OwnerOperations> {
  const [shift, report, suppliers, batches, pending] = await Promise.all([
    client
      .from("posinv_shifts")
      .select("*")
      .eq("opened_by", userId)
      .eq("status", "OPEN")
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client.rpc("posinv_owner_daily_report"),
    client
      .from("posinv_supplier_orders")
      .select("id,vendor_name,status,created_at,sent_at")
      .order("created_at", { ascending: false })
      .limit(8),
    client
      .from("posinv_stock_batches")
      .select("id,sku,batch_number,expires_on,qty_remaining,vendor_name")
      .gt("qty_remaining", 0)
      .not("expires_on", "is", null)
      .order("expires_on")
      .limit(20),
    canManage
      ? client
          .from("posinv_orders")
          .select("id,party,mpesa_amount,mpesa_receipt,order_on")
          .eq("type", "SALE")
          .eq("payment_status", "PENDING")
          .in("payment_method", ["MPESA", "SPLIT"])
          .order("order_on", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ])
  const error =
    shift.error ||
    report.error ||
    suppliers.error ||
    batches.error ||
    pending.error
  if (error) throw error
  return {
    shift: shift.data,
    report: asRecord(report.data),
    supplierOrders: suppliers.data ?? [],
    expiringBatches: batches.data ?? [],
    pendingMpesa: pending.data ?? [],
  }
}

export async function updateKenyaSettings(
  client: SupabaseClient,
  settings: KenyaSettings
) {
  const { data, error } = await client.rpc("posinv_update_kenya_settings", {
    p_store_name: settings.storeName.trim(),
    p_tax_mode: settings.taxMode,
    p_default_language: settings.defaultLanguage,
    p_store_profile: settings.storeProfile,
    p_owner_phone: settings.ownerPhone.trim() || null,
    p_require_shift: settings.requireShift,
    p_mpesa_shortcode: settings.mpesaShortcode.trim() || null,
    p_mpesa_shortcode_type: settings.mpesaShortcodeType,
  })
  if (error) throw error
  return mapSettings(data)
}
