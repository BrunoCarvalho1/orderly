import type { Coverage, Fulfillment, Sale } from '../../shared/types.js'

export interface SyncCursor { updatedSince: string; cursor?: string }
export interface CollectionBatch<T> {
  records: T[]
  /** Must describe a completely fetched interval, never a partial/error result. */
  coverage: Coverage
  nextCursor?: string
}
export interface SalesConnector {
  id: string; method: 'api' | 'scheduled-report' | 'browser'
  fetchOrders(cursor: SyncCursor, signal: AbortSignal): Promise<CollectionBatch<Sale>>
}
export interface FulfillmentConnector {
  id: string; method: 'api' | 'scheduled-report' | 'browser'
  fetchFulfillments(cursor: SyncCursor, signal: AbortSignal): Promise<CollectionBatch<Fulfillment>>
}
// Production adapters are intentionally not simulated as connected accounts.
// Credentials, permissions, pagination and field mappings must be validated per provider.
