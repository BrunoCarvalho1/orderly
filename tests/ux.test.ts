import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeFilters, readRoute, routeUrl, filterChips, ageLabel, connectionHealth } from '../shared/ux.js'
import { readDraft, saveDraft } from '../src/lib/drafts.js'
import type { Connection } from '../shared/types.js'

test('endereços inválidos usam opções válidas e não quebram os seletores', () => {
  const route = readRoute('?view=constructor&range=30d&status=desconhecido&page=Infinity&pageSize=999&platform=Desconhecida')
  assert.equal(route.view, 'overview'); assert.equal(route.filters.range, '7d'); assert.equal(route.filters.status, 'all'); assert.equal(route.filters.page, 1); assert.equal(route.filters.pageSize, 10); assert.equal(route.filters.platform, 'all')
})
test('endereço do pedido preserva filtros exatos e caracteres especiais', () => {
  const filters = normalizeFilters({ sku: 'SKU +/3', accountId: 'conta & teste', search: 'João', payment: 'paid', range: '24h', page: 3 })
  const route = readRoute(routeUrl('orders', filters, 'sale-123'))
  assert.deepEqual(route.filters, filters); assert.equal(route.orderId, 'sale-123'); assert.equal(route.view, 'orders')
  assert.equal(readRoute('?view=orders').filters.search, '')
})
test('filtros aplicados por atalhos ficam visíveis e removíveis', () => {
  const chips = filterChips({ sku: 'KIT-3', accountId: 'a1', status: 'received', payment: 'paid' })
  assert.deepEqual(chips.map(c => c.key), ['status', 'payment', 'sku', 'accountId'])
  assert.equal(filterChips({}).length, 0)
})
test('tempo de pedidos sem pagamento não é apresentado como tempo desde pagamento', () => {
  assert.equal(ageLabel(70, 'refunded'), '—'); assert.equal(ageLabel(0.3), '< 1h'); assert.equal(ageLabel(50), '2d 2h')
})
test('saúde exibida acompanha a expiração da cobertura e rejeita datas inválidas', () => {
  const now = Date.now()
  const c: Connection = { id: 'so', name: 'ShipOffers', account: 'a', kind: 'supplier', method: 'API', status: 'demo', lastSuccessAt: new Date(now).toISOString(), nextRunAt: null, message: '', coverage: { available: true, lastSuccessAt: new Date(now).toISOString(), from: '', to: '', maxAgeMinutes: 30 } }
  assert.equal(connectionHealth(c, now).status, 'demo'); assert.equal(connectionHealth(c, now + 31 * 60_000).status, 'attention')
  assert.equal(connectionHealth({ ...c, coverage: { ...c.coverage!, lastSuccessAt: 'inválido' } }, now).status, 'attention')
})
test('rascunho é separado por pedido e pode ser limpo após confirmação', () => {
  const values = new Map<string, string>()
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) }, removeItem: (key: string) => { values.delete(key) } }
  const draft = { content: 'Conferir endereço.', requestId: 'request-12345', submittedContent: 'Conferir endereço.' }
  assert.equal(saveDraft('draft-a', draft, storage), true)
  assert.deepEqual(readDraft('draft-a', storage), draft)
  assert.equal(readDraft('draft-b', storage).content, '')
  saveDraft('draft-a', { content: '', requestId: '', submittedContent: '' }, storage)
  assert.equal(readDraft('draft-a', storage).content, '')
})
test('armazenamento do navegador indisponível mantém rascunho durante a navegação', () => {
  const blocked = { getItem: () => { throw new Error('Indisponível') }, setItem: () => { throw new Error('Indisponível') }, removeItem: () => {} }
  assert.equal(saveDraft('draft-blocked', { content: 'Não perder.', requestId: '', submittedContent: '' }, blocked), false)
  assert.equal(readDraft('draft-blocked', blocked).content, 'Não perder.')
})
