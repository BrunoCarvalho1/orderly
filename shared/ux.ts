import { statusMeta, type OrderFilters, type Connection } from './types.js'

export const viewLabels = { overview: 'Visão geral', orders: 'Conciliação', connections: 'Integrações', products: 'Produtos e SKUs', analysis: 'Chat com IA' } as const
export type View = keyof typeof viewLabels
export const periodLabels: Record<string, string> = { '24h': 'Últimas 24 horas', '48h': 'Últimas 48 horas', '7d': 'Últimos 7 dias' }
export const defaults = { range: '7d', platform: 'all', supplier: 'all', status: 'all', search: '', page: 1, pageSize: 10, sort: 'date', direction: 'desc', sku: '', accountId: '', payment: 'all' }
const boundedText = (value: unknown, maximum: number) => typeof value === 'string' ? value.trim().slice(0, maximum) : ''
const choice = (value: unknown, values: string[], fallback: string) => typeof value === 'string' && values.includes(value) ? value : fallback

/** One canonical filter contract for URLs, both frontends, and backend queries. */
export function normalizeFilters(input: Record<string, unknown> | OrderFilters = {}): Required<OrderFilters> {
  const page = Number(input.page)
  const pageSize = Number(input.pageSize)
  return {
    range: choice(input.range, Object.keys(periodLabels), '7d'),
    platform: choice(input.platform, ['Cartpanda', 'BuyGoods', 'ClickBank', 'Digistore24', 'JVZoo'], 'all'),
    supplier: choice(input.supplier, ['ShipOffers', 'RedRock'], 'all'),
    status: choice(input.status, [...Object.keys(statusMeta), 'issues', 'received'], 'all'),
    payment: choice(input.payment, ['paid', 'pending', 'refunded'], 'all'),
    sort: choice(input.sort, ['date', 'id', 'age'], 'date'), direction: choice(input.direction, ['asc', 'desc'], 'desc'),
    search: boundedText(input.search, 200), sku: boundedText(input.sku, 150), accountId: boundedText(input.accountId, 150),
    page: Number.isFinite(page) && page >= 1 ? Math.min(1_000_000, Math.floor(page)) : 1,
    pageSize: [10, 20, 50].includes(pageSize) ? pageSize : 10,
  }
}
export function readRoute(search: string) {
  const params = new URLSearchParams(search)
  const rawView = params.get('view') ?? ''
  return { view: (Object.hasOwn(viewLabels, rawView) ? rawView : 'overview') as View, filters: normalizeFilters(Object.fromEntries(params)), orderId: boundedText(params.get('order'), 150) || null }
}
export function routeUrl(view: View, filters: OrderFilters, orderId: string | null = null) {
  const values = normalizeFilters(filters)
  const params = new URLSearchParams({ view })
  for (const [key, value] of Object.entries(values)) if (value !== defaults[key as keyof typeof defaults]) params.set(key, String(value))
  if (orderId) params.set('order', orderId)
  return `?${params}`
}
export function filterChips(input: OrderFilters) {
  const f = normalizeFilters(input)
  const chips: { key: keyof OrderFilters; label: string }[] = []
  if (f.platform !== 'all') chips.push({ key: 'platform', label: f.platform })
  if (f.supplier !== 'all') chips.push({ key: 'supplier', label: f.supplier })
  if (f.status !== 'all') chips.push({ key: 'status', label: f.status === 'issues' ? 'Precisam de atenção' : f.status === 'received' ? 'Recebidos corretamente' : statusMeta[f.status as keyof typeof statusMeta].label })
  if (f.payment !== 'all') chips.push({ key: 'payment', label: f.payment === 'paid' ? 'Pagamento aprovado' : f.payment === 'refunded' ? 'Reembolsado' : 'Pagamento pendente' })
  if (f.sku) chips.push({ key: 'sku', label: `SKU: ${f.sku}` })
  if (f.accountId) chips.push({ key: 'accountId', label: `Conta: ${f.accountId}` })
  if (f.search) chips.push({ key: 'search', label: `Busca: ${f.search}` })
  return chips
}
export function ageLabel(hours: number, payment = 'paid') {
  if (payment !== 'paid' || !Number.isFinite(hours)) return '—'
  if (hours < 1) return '< 1h'
  if (hours < 48) return `${Math.floor(hours)}h`
  return `${Math.floor(hours / 24)}d${Math.floor(hours % 24) ? ` ${Math.floor(hours % 24)}h` : ''}`
}
export function connectionHealth(connection: Connection, now = Date.now()): Connection {
  if (!connection.coverage) return connection
  const c = connection.coverage
  const timestamp = Date.parse(c.lastSuccessAt)
  const stale = !c.available || !Number.isFinite(timestamp) || timestamp > now + 60_000 || now - timestamp > c.maxAgeMinutes * 60_000
  return stale ? { ...connection, status: 'attention', message: `${connection.name}: coleta indisponível ou desatualizada neste cenário. Os pedidos afetados aguardam verificação.` } : connection
}
