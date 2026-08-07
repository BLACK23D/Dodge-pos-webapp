import assert from "node:assert/strict"
import test from "node:test"

import {
  calculateCart,
  canQueueOfflineOrder,
  nextQuantity,
  type CartLine,
  validateTender,
} from "./pos-domain.ts"

const line: CartLine = {
  product: {
    sku: "SKU-1",
    barcode: null,
    name: "Milk",
    category: "Dairy",
    subcategory: null,
    salesPrice: 116,
    purchasePrice: 80,
    imageUrl: null,
    taxCategory: "GENERAL",
    unitType: "EA",
    reorderLevel: 5,
    preferredVendor: null,
    onHand: 2,
  },
  quantity: 2,
  discountRate: 0.1,
}

test("preserves inclusive VAT and discount rules", () => {
  assert.deepEqual(calculateCart([line], "SALE", "VAT_INCLUSIVE", 0.16), {
    subtotal: 180,
    discount: 23.2,
    tax: 28.8,
    grandTotal: 208.8,
    itemCount: 2,
  })
})

test("purchase mode never adds sale tax", () => {
  assert.deepEqual(calculateCart([line], "PURCHASE", "VAT_EXCLUSIVE", 0.16), {
    subtotal: 144,
    discount: 16,
    tax: 0,
    grandTotal: 144,
    itemCount: 2,
  })
})

test("blocks overselling and permits removal", () => {
  assert.equal(nextQuantity(2, 1, "SALE", 2), 2)
  assert.equal(nextQuantity(2, -1, "SALE", 2), 1)
})

test("offline queue is restricted to cash sales", () => {
  assert.equal(canQueueOfflineOrder("SALE", "CASH"), true)
  assert.equal(canQueueOfflineOrder("SALE", "MPESA"), false)
  assert.equal(canQueueOfflineOrder("PURCHASE", "CASH"), false)
})

test("tender validation catches short and unreconciled payments", () => {
  assert.match(
    validateTender({
      method: "CASH",
      cash: 50,
      mpesa: 0,
      grandTotal: 100,
      online: true,
    }) ?? "",
    /short/
  )
  assert.match(
    validateTender({
      method: "MPESA",
      cash: 0,
      mpesa: 100,
      grandTotal: 100,
      online: true,
    }) ?? "",
    /receipt/
  )
})
