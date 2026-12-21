import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reconcile, referenceKey } from '../server/reconcile.js'
import { createDemoData } from '../server/demo-data.js'
import type { Coverage, Fulfillment, ProductMapping, Sale } from '../shared/types.js'

const now = new Date('2026-12-16T18:00:00Z')
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString()
const sale: Sale = { id: 's1', externalId: '123', platform: 'Cartpanda', accountId: 'a1', accountName: 'Conta 1', customer: 'Cliente', email: 'cliente@example.com', country: 'US', productName: 'Kit', sku: 'KIT3', quantity: 1, paidAt: ago(6), createdAt: ago(6.1), payment: 'paid', supplier: 'ShipOffers' }
const mapping: ProductMapping = { id: 'm1', platform: 'Cartpanda', accountId: 'a1', salesSku: 'KIT3', supplier: 'ShipOffers', supplierSku: 'BOTTLE', unitsPerSale: 3, productName: 'Kit', integrationHours: 2, shippingHours: 48 }
const coverage: Coverage = { available: true, lastSuccessAt: ago(0.05), from: ago(200), to: now.toISOString(), maxAgeMinutes: 30 }
const fulfillment: Fulfillment = { id: 'f1', platform: sale.platform, accountId: sale.accountId, salesOrderId: sale.externalId, supplier: sale.supplier, receivedAt: ago(5.7), items: [{ sku: 'BOTTLE', quantity: 3 }], shipments: [] }
const run = (s = sale, f: Fulfillment[] = [], m: ProductMapping | undefined = mapping, c = coverage) => reconcile(s, f, m, c, now)

test('pedido pago ausente só vira alerta com coleta completa e atualizada', () => { assert.equal(run().status, 'missing') })
test('falha de coleta não produz alerta de pedido ausente', () => { assert.equal(run(sale, [], mapping, { ...coverage, available: false }).status, 'unverified') })
test('coleta antiga é sinalizada mesmo se tiver retornado pedidos anteriormente', () => { assert.equal(run(sale, [fulfillment], mapping, { ...coverage, lastSuccessAt: ago(2) }).status, 'unverified') })
test('pedido fora do intervalo coletado aguarda verificação', () => { assert.equal(run(sale, [], mapping, { ...coverage, from: ago(1) }).status, 'unverified') })
test('janela de integração evita alerta prematuro', () => { assert.equal(run({ ...sale, paidAt: ago(1) }).status, 'pending') })
test('mesmo ID em outra conta não corresponde à venda', () => { assert.equal(run(sale, [{ ...fulfillment, accountId: 'outra-conta' }]).status, 'missing'); assert.notEqual(referenceKey(sale), referenceKey({ ...sale, accountId: 'outra-conta' })) })
test('mesmo ID em outra plataforma não corresponde à venda', () => { assert.equal(run(sale, [{ ...fulfillment, platform: 'BuyGoods' }]).status, 'missing') })
test('kit comercial é convertido para unidades físicas', () => { const result = run(sale, [fulfillment]); assert.equal(result.expectedUnits, 3); assert.equal(result.status, 'processing') })
test('quantidade de itens divergente é detectada', () => { assert.equal(run(sale, [{ ...fulfillment, items: [{ sku: 'BOTTLE', quantity: 1 }] }]).status, 'mismatch') })
test('SKU diferente é detectado mesmo com a quantidade correta', () => { assert.equal(run(sale, [{ ...fulfillment, items: [{ sku: 'OTHER', quantity: 3 }] }]).status, 'mismatch') })
test('repetir o mesmo registro do fornecedor não duplica unidades', () => { const result = run(sale, [fulfillment, fulfillment]); assert.equal(result.receivedUnits, 3); assert.equal(result.status, 'processing') })
test('rastreio sem despacho permanece como etiqueta criada', () => { const result = run(sale, [{ ...fulfillment, shipments: [{ id: 'v1', tracking: 'DEMO', items: fulfillment.items, labelCreatedAt: ago(1) }] }]); assert.equal(result.status, 'tracking'); assert.equal(result.dispatchedUnits, 0) })
test('envio parcial não é confundido com envio completo', () => { const result = run(sale, [{ ...fulfillment, shipments: [{ id: 'v1', tracking: 'DEMO', items: [{ sku: 'BOTTLE', quantity: 1 }], dispatchedAt: ago(1) }] }]); assert.equal(result.status, 'partial'); assert.equal(result.dispatchedUnits, 1) })
test('vários volumes podem completar uma única venda', () => { const result = run(sale, [{ ...fulfillment, shipments: [{ id: 'v1', items: [{ sku: 'BOTTLE', quantity: 1 }], dispatchedAt: ago(1) }, { id: 'v2', items: [{ sku: 'BOTTLE', quantity: 2 }], dispatchedAt: ago(1) }] }]); assert.equal(result.status, 'shipped'); assert.equal(result.dispatchedUnits, 3) })
test('reembolso é excluído do comparador operacional', () => { assert.equal(run({ ...sale, payment: 'refunded' }).status, 'excluded') })
test('SKU sem equivalência não recebe validação de itens', () => { assert.equal(reconcile(sale, [fulfillment], undefined, coverage, now).status, 'unmapped') })
test('vínculo de outra conta não é utilizado', () => { assert.equal(run(sale, [fulfillment], { ...mapping, accountId: 'a2' }).status, 'unmapped') })
test('prazo de despacho conta a partir do recebimento', () => { assert.equal(run({ ...sale, paidAt: ago(70) }, [{ ...fulfillment, receivedAt: ago(60) }]).status, 'late'); assert.equal(run({ ...sale, paidAt: ago(70) }, [fulfillment]).status, 'processing') })
test('o cenário demonstra todos os pedidos do fornecedor sem coleta como não verificados', () => {
  const data = createDemoData(now)
  const rows = data.sales.filter(s => s.supplier === 'RedRock' && s.payment === 'paid')
  assert.ok(rows.length > 100)
  for (const s of rows) assert.equal(reconcile(s, data.fulfillments, data.mappings.find(m => m.platform === s.platform && m.salesSku === s.sku), data.coverage.RedRock, now).status, 'unverified')
})
