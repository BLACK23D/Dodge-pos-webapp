export type OrderMode = "SALE" | "PURCHASE"
export type PaymentMethod = "CASH" | "MPESA" | "SPLIT"
export type TaxMode = "NON_VAT" | "VAT_INCLUSIVE" | "VAT_EXCLUSIVE"

export type PosProduct = {
  sku: string
  barcode: string | null
  name: string
  category: string | null
  subcategory: string | null
  salesPrice: number
  purchasePrice: number
  imageUrl: string | null
  taxCategory: string | null
  unitType: string | null
  reorderLevel: number
  preferredVendor: string | null
  onHand: number
}

export type CartLine = {
  product: PosProduct
  quantity: number
  discountRate: number
}

export type CartTotals = {
  subtotal: number
  discount: number
  tax: number
  grandTotal: number
  itemCount: number
}

export const roundMoney = (value: number) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100

export const unitPrice = (line: CartLine, mode: OrderMode) =>
  mode === "SALE" ? line.product.salesPrice : line.product.purchasePrice

export function lineAmounts(
  line: CartLine,
  mode: OrderMode,
  taxMode: TaxMode,
  taxRate: number
) {
  const gross = roundMoney(unitPrice(line, mode) * line.quantity)
  const discount = roundMoney(
    gross * Math.min(1, Math.max(0, line.discountRate))
  )
  const base = roundMoney(gross - discount)
  const taxable =
    mode === "SALE" &&
    line.product.taxCategory === "GENERAL" &&
    taxMode !== "NON_VAT"
  const tax = !taxable
    ? 0
    : taxMode === "VAT_INCLUSIVE"
      ? roundMoney(base - base / (1 + taxRate))
      : roundMoney(base * taxRate)
  const total = taxMode === "VAT_EXCLUSIVE" ? roundMoney(base + tax) : base
  return { gross, discount, subtotal: roundMoney(total - tax), tax, total }
}

export function calculateCart(
  lines: CartLine[],
  mode: OrderMode,
  taxMode: TaxMode,
  taxRate: number
): CartTotals {
  return lines.reduce<CartTotals>(
    (totals, line) => {
      const amounts = lineAmounts(line, mode, taxMode, taxRate)
      totals.subtotal = roundMoney(totals.subtotal + amounts.subtotal)
      totals.discount = roundMoney(totals.discount + amounts.discount)
      totals.tax = roundMoney(totals.tax + amounts.tax)
      totals.grandTotal = roundMoney(totals.grandTotal + amounts.total)
      totals.itemCount += line.quantity
      return totals
    },
    { subtotal: 0, discount: 0, tax: 0, grandTotal: 0, itemCount: 0 }
  )
}

export function validateTender({
  method,
  cash,
  mpesa,
  grandTotal,
  receipt,
  online,
}: {
  method: PaymentMethod
  cash: number
  mpesa: number
  grandTotal: number
  receipt?: string
  online: boolean
}) {
  if (![cash, mpesa, grandTotal].every(Number.isFinite))
    return "Enter valid payment amounts."
  if (cash < 0 || mpesa < 0) return "Payment amounts cannot be negative."
  if (method !== "CASH" && !Number.isInteger(mpesa))
    return "M-PESA accepts whole shillings only."
  if (cash + mpesa < grandTotal)
    return `Tendered amount is KSh ${roundMoney(grandTotal - cash - mpesa).toFixed(2)} short.`
  if (method !== "CASH" && !receipt?.trim())
    return "Send an STK Push or enter the M-PESA receipt."
  if (!online && method !== "CASH")
    return "Only cash sales can be queued while offline."
  return null
}

export const canQueueOfflineOrder = (mode: OrderMode, method: PaymentMethod) =>
  mode === "SALE" && method === "CASH"

export function nextQuantity(
  current: number,
  delta: number,
  mode: OrderMode,
  available: number
) {
  const candidate = Math.max(0, current + delta)
  if (mode === "SALE" && Number.isFinite(available) && candidate > available)
    return current
  return candidate
}
