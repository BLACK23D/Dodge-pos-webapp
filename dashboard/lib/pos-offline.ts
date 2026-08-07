import type { SupabaseClient } from "@supabase/supabase-js"

import { createPosOrder, type CreateOrderInput } from "@/lib/pos-service"

export type QueuedOrder = CreateOrderInput & {
  userId: string
  createdAt: string
}

const DATABASE = "dodge-pos-next"
const STORE = "offline-orders"

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE))
        request.result.createObjectStore(STORE, { keyPath: "requestId" })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function queueOfflineOrder(order: QueuedOrder) {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite")
    transaction.objectStore(STORE).put(order)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

async function listQueuedOrders(userId: string) {
  const database = await openDatabase()
  const rows = await new Promise<QueuedOrder[]>((resolve, reject) => {
    const request = database.transaction(STORE).objectStore(STORE).getAll()
    request.onsuccess = () =>
      resolve(
        (request.result as QueuedOrder[]).filter((row) => row.userId === userId)
      )
    request.onerror = () => reject(request.error)
  })
  database.close()
  return rows.sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt)
  )
}

async function removeQueuedOrder(requestId: string) {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite")
    transaction.objectStore(STORE).delete(requestId)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function syncOfflineOrders(
  client: SupabaseClient,
  userId: string
) {
  const rows = await listQueuedOrders(userId)
  let synced = 0
  for (const row of rows) {
    const { userId: queuedUserId, createdAt, ...input } = row
    void queuedUserId
    void createdAt
    await createPosOrder(client, input)
    await removeQueuedOrder(row.requestId)
    synced += 1
  }
  return synced
}
