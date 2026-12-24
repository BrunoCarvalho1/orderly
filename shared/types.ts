export type Platform = 'Cartpanda' | 'BuyGoods' | 'ClickBank' | 'Digistore24' | 'JVZoo'
export type Supplier = 'ShipOffers' | 'RedRock'
export type OrderStatus = 'shipped' | 'tracking' | 'processing' | 'pending' | 'missing' | 'late' | 'partial' | 'mismatch' | 'unverified' | 'unmapped' | 'excluded'
export type Severity = 'success' | 'info' | 'warning' | 'danger' | 'neutral'
export interface Sale {
  id: string; externalId: string; platform: Platform; accountId: string; accountName: string
  customer: string; email: string; country: string; productName: string; sku: string
  quantity: number; paidAt: string; createdAt: string; payment: 'paid' | 'refunded' | 'pending'
  supplier: Supplier
}
export interface ProductMapping {
  id: string; platform: Platform; accountId: string; salesSku: string; supplier: Supplier
  supplierSku: string; unitsPerSale: number; productName: string; integrationHours: number; shippingHours: number
}
export interface Shipment {
  id: string; items: { sku: string; quantity: number }[]; tracking?: string; carrier?: string
  labelCreatedAt?: string; dispatchedAt?: string
}
export interface Fulfillment {
  id: string; platform: Platform; accountId: string; salesOrderId: string; supplier: Supplier
  receivedAt: string; items: { sku: string; quantity: number }[]; shipments: Shipment[]
}
export interface Coverage {
  available: boolean; lastSuccessAt: string; from: string; to: string; maxAgeMinutes: number
}
export interface Assessment {
  status: OrderStatus; severity: Severity; reason: string; nextAction: string
  expectedUnits: number | null; receivedUnits: number; dispatchedUnits: number; ageHours: number
  fulfillmentIds: string[]; shipments: Shipment[]
}
export interface OrderRow extends Sale { assessment: Assessment; owner?: string; reviewed?: boolean }
export interface Connection {
  id: string; name: string; kind: 'sales' | 'supplier'; method: string; account: string
  status: 'demo' | 'attention' | 'planned'; lastSuccessAt: string | null; nextRunAt: string | null
  message: string; coverage?: Coverage
}
export interface Note { id: string; orderId: string; content: string; createdAt: string; author: string; requestId?: string }
export interface OrderDetail { order: OrderRow; mapping?: ProductMapping; fulfillments: Fulfillment[]; notes: Note[]; sourceHealth: Coverage; workspaceWarning?: string }
export interface OrderFilters { search?: string; platform?: string; supplier?: string; status?: string; range?: string; sort?: string; direction?: string; page?: number; pageSize?: number; sku?: string; accountId?: string; payment?: string }
export interface OrderList { items: OrderRow[]; total: number; page: number; pageSize: number; facets: { all: number; issues: number; shipped: number; unverified: number }; warnings: string[]; updatedAt: string; demo: true }
export interface Dashboard {
  total: number; issues: number; pending: number; unverified: number; healthy: number; eligible: number
  rate: number; series: { day: string; label: string; received: number; orders: number }[]
  platforms: { name: Platform; total: number; issues: number; rate: number; eligible: number }[]
  priority: OrderRow[]; updatedAt: string; demo: true
}
export const statusMeta: Record<OrderStatus, { label: string; severity: Severity }> = {
  shipped: { label: 'Despacho informado', severity: 'success' },
  tracking: { label: 'Etiqueta criada', severity: 'info' },
  processing: { label: 'Em processamento', severity: 'info' },
  pending: { label: 'Aguardando integração', severity: 'neutral' },
  missing: { label: 'Ausente no fornecedor', severity: 'danger' },
  late: { label: 'Envio em atraso', severity: 'danger' },
  partial: { label: 'Envio parcial', severity: 'warning' },
  mismatch: { label: 'Itens divergentes', severity: 'danger' },
  unverified: { label: 'Verificação pendente', severity: 'warning' },
  unmapped: { label: 'SKU sem vínculo', severity: 'warning' },
  excluded: { label: 'Fora da conciliação', severity: 'neutral' },
}
export const issueStatuses: OrderStatus[] = ['missing', 'late', 'partial', 'mismatch', 'unmapped']
export const receivedStatuses: OrderStatus[] = ['shipped', 'tracking', 'processing', 'partial', 'late']
