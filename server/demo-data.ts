import type { Connection, Coverage, Fulfillment, Platform, ProductMapping, Sale, Supplier } from '../shared/types.js'

export const platforms: Platform[] = ['Cartpanda', 'BuyGoods', 'ClickBank', 'Digistore24']
const catalog = [
  { name: 'Vita Balance', sku: 'VITA-3', supplierSku: 'VB-BOTTLE', units: 3 },
  { name: 'Daily Greens', sku: 'GREEN-6', supplierSku: 'DG-BOTTLE', units: 6 },
  { name: 'Sleep Ritual', sku: 'SLEEP-1', supplierSku: 'SR-BOTTLE', units: 1 },
  { name: 'Pure Essentials', sku: 'PURE-3', supplierSku: 'PE-BOTTLE', units: 3 },
]

export function createDemoData(now = new Date()) {
  const isoAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()
  const mappings: ProductMapping[] = platforms.flatMap((platform, p) => catalog.map((product, i) => ({
    id: `map-${p}-${i}`, platform, accountId: `account-${p}`, salesSku: product.sku,
    supplier: (i % 2 ? 'RedRock' : 'ShipOffers') as Supplier, supplierSku: product.supplierSku,
    unitsPerSale: product.units, productName: product.name, integrationHours: 2, shippingHours: 48,
  })))
  const sales: Sale[] = []
  const fulfillments: Fulfillment[] = []
  const names = ['Alex Morgan', 'Jordan Smith', 'Taylor Davis', 'Casey Wilson', 'Robin Garcia', 'Sam Miller', 'Jamie Clark', 'Drew Martin']
  for (let i = 0; i < 1260; i++) {
    const p = i % 4
    const platform = platforms[p]!
    const productIndex = Math.floor(i / 4) % 4
    const product = catalog[productIndex]!
    const supplier: Supplier = productIndex % 2 ? 'RedRock' : 'ShipOffers'
    const age = 0.12 + i * (167 / 1260)
    const scenario = (Math.floor(i / 4) * 7 + p * 3) % 100
    const id = `${platform.slice(0, 2).toUpperCase()}-${84100 + i}`
    const sale: Sale = {
      id: `sale-${i}`, externalId: id, platform, accountId: `account-${p}`, accountName: `Wellness / ${platform}`,
      customer: names[i % names.length]!, email: `cliente${i + 1}@example.com`, country: ['US', 'BR', 'GB', 'CA'][p]!,
      productName: product.name, sku: scenario === 99 ? 'NEW-KIT' : product.sku, quantity: 1,
      paidAt: isoAgo(age), createdAt: isoAgo(age + 0.05), supplier,
      payment: scenario === 98 ? 'refunded' : scenario === 97 ? 'pending' : 'paid',
    }
    sales.push(sale)
    if (scenario < 5 || scenario === 99 || age < 0.4) continue
    const items = [{ sku: scenario === 10 ? 'INCORRECT-SKU' : product.supplierSku, quantity: product.units }]
    const shipments: Fulfillment['shipments'] = []
    const dispatched = scenario >= 19 && age > 8
    const partial = scenario >= 11 && scenario <= 13 && product.units > 1 && age > 8
    const label = scenario >= 14 && scenario <= 18 && age > 2
    if (dispatched || partial || label) shipments.push({
      id: `shipment-${i}`, items: [{ sku: product.supplierSku, quantity: partial ? 1 : product.units }],
      tracking: `DEMO${9400000000 + i}`, carrier: p === 1 ? 'USPS' : 'DHL',
      labelCreatedAt: isoAgo(Math.max(0, age - 1)),
      dispatchedAt: dispatched || partial ? isoAgo(Math.max(0, age - 6)) : undefined,
    })
    // A few orders contain two physical volumes, rather than two independent sales.
    if (dispatched && product.units === 6 && i % 9 === 0) {
      shipments[0]!.items[0]!.quantity = 3
      shipments.push({ ...shipments[0]!, id: `shipment-${i}-2`, tracking: `DEMO${9500000000 + i}`, items: [{ sku: product.supplierSku, quantity: 3 }] })
    }
    fulfillments.push({ id: `fulfillment-${i}`, platform, accountId: sale.accountId, salesOrderId: id, supplier, receivedAt: isoAgo(Math.max(0, age - 0.3)), items, shipments })
  }
  const coverage: Record<Supplier, Coverage> = {
    ShipOffers: { available: true, lastSuccessAt: isoAgo(0.03), from: isoAgo(24 * 8), to: now.toISOString(), maxAgeMinutes: 30 },
    RedRock: { available: false, lastSuccessAt: isoAgo(2.2), from: isoAgo(24 * 8), to: isoAgo(2.2), maxAgeMinutes: 30 },
  }
  const connections: Connection[] = [
    ...platforms.map((name, i): Connection => ({ id: `conn-${i}`, name, kind: 'sales', method: name === 'BuyGoods' ? 'Relatório agendado' : 'API + eventos', account: `Wellness / ${name}`, status: 'demo', lastSuccessAt: isoAgo(0.02 + i * 0.01), nextRunAt: null, message: 'Cenário demonstrativo. Nenhuma conta real está conectada.' })),
    { id: 'shipoffers', name: 'ShipOffers', kind: 'supplier', method: 'API prevista', account: 'Wellness / ShipOffers', status: 'demo', lastSuccessAt: coverage.ShipOffers.lastSuccessAt, nextRunAt: null, message: 'Coleta completa simulada para demonstrar a conciliação.', coverage: coverage.ShipOffers },
    { id: 'redrock', name: 'RedRock', kind: 'supplier', method: 'Acesso a validar', account: 'Wellness / RedRock', status: 'attention', lastSuccessAt: coverage.RedRock.lastSuccessAt, nextRunAt: null, message: 'Falha de coleta simulada. Pedidos afetados ficam com verificação pendente, sem alertas falsos de ausência.', coverage: coverage.RedRock },
  ]
  return { sales, fulfillments, mappings, coverage, connections, seededAt: now }
}
