import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildAnalysis, normalizeAnalysisScope } from '../server/analysis.js'
import { AnalysisService, type AnalysisProvider } from '../server/analysis-worker.js'
import { ServiceError } from '../server/errors.js'
import { statusMeta, type OrderRow, type OrderStatus } from '../shared/types.js'

const now = new Date('2026-12-20T03:00:00.000Z')
function row(id: string, status: OrderStatus, createdAt = '2026-12-19T12:00:00.000Z', extra: Partial<OrderRow> = {}): OrderRow {
  return { id, externalId: `PRIVATE-${id}`, customer: 'Cliente particular', email: 'private@example.com', platform: 'Cartpanda', accountId: 'private-account', accountName: 'Conta particular', country: 'BR', productName: 'Produto A', sku: 'SKU-3', quantity: 1, paidAt: createdAt, createdAt, payment: 'paid', supplier: 'ShipOffers', assessment: { status, severity: statusMeta[status].severity, reason: 'fixture', nextAction: 'fixture', expectedUnits: 3, receivedUnits: status === 'shipped' ? 3 : 0, dispatchedUnits: status === 'shipped' ? 3 : 0, ageHours: 12, fulfillmentIds: status === 'shipped' ? ['private-fulfillment'] : [], shipments: [] }, ...extra }
}
const scope = { range: 'custom', from: '2026-12-19', to: '2026-12-19' }

test('análise usa o dia completo em Brasília e exclui o começo do dia seguinte', () => {
  const rows = [row('before', 'shipped', '2026-12-19T02:59:59Z'), row('start', 'shipped', '2026-12-19T03:00:00Z'), row('end', 'late', '2026-12-20T02:59:59Z'), row('after', 'late', '2026-12-20T03:00:00Z')]
  const result = buildAnalysis(rows, scope, now.toISOString(), now)
  assert.equal(result.totals.orders, 2)
  assert.equal(result.totals.issues, 1)
  assert.equal(result.daily.length, 1)
  assert.equal(result.daily[0].orders, 2)
})
test('recortes inválidos são rejeitados em vez de normalizados para outro período', () => {
  for (const invalid of [{ range: 'other' }, { ...scope, from: '2026-02-30' }, { ...scope, from: '2026-12-20' }, { ...scope, to: '2028-01-01' }, { range: 'custom' }, { supplier: 'outro' }]) assert.throws(() => normalizeAnalysisScope(invalid), ServiceError)
})
test('resumo agrega todos os pedidos e conserva a distinção entre exceção e coleta pendente', () => {
  const rows = Array.from({ length: 120 }, (_, i) => row(String(i), i < 60 ? 'shipped' : 'unverified'))
  rows.push(row('missing', 'missing'), row('refund', 'excluded', undefined, { payment: 'refunded' }))
  const result = buildAnalysis(rows, scope, now.toISOString(), now)
  assert.equal(result.totals.orders, 122)
  assert.equal(result.totals.paid, 121)
  assert.equal(result.totals.issues, 1)
  assert.equal(result.totals.unverified, 60)
  assert.equal(result.totals.receiptRate, 98.4)
  assert.equal(result.statuses.reduce((sum, status) => sum + status.count, 0), 122)
  assert.equal(result.products[0].total, 122)
})
test('plataforma e fornecedor aplicam-se antes dos totais e dos agrupamentos', () => {
  const rows = [row('a', 'late'), row('b', 'unverified', undefined, { supplier: 'RedRock' }), row('c', 'missing', undefined, { platform: 'BuyGoods' })]
  const result = buildAnalysis(rows, { ...scope, platform: 'Cartpanda', supplier: 'ShipOffers' }, now.toISOString(), now)
  assert.equal(result.totals.orders, 1)
  assert.equal(result.totals.issues, 1)
  assert.equal(result.suppliers.length, 1)
  assert.equal(result.platforms[0].name, 'Cartpanda')
})
test('intervalo vazio não produz taxa nem confirma ausência de vendas', () => {
  const result = buildAnalysis([], scope, now.toISOString(), now)
  assert.equal(result.totals.receiptRate, null)
  assert.equal(result.insights[0].id, 'empty')
  assert.match(result.insights[0].description, /não comprova/)
})
test('contexto de análise exclui clientes, IDs, contas e registros de cumprimento', () => {
  const result = JSON.stringify(buildAnalysis([row('secret', 'shipped')], scope, now.toISOString(), now))
  for (const privateValue of ['Cliente particular', 'private@example.com', 'PRIVATE-secret', 'private-account', 'Conta particular', 'private-fulfillment']) assert.equal(result.includes(privateValue), false)
})
test('período maior que o histórico é sinalizado e não inventa comparação', () => {
  const result = buildAnalysis([row('a', 'tracking')], { range: '30d' }, now.toISOString(), now)
  assert.equal(result.partialHistory, true)
  assert.ok(result.limitations.some(text => text.includes('comparar períodos')))
  assert.equal(result.insights.find(item => item.id === 'labels')?.title, 'Etiqueta criada ainda não confirma despacho')
})
async function completed(service: AnalysisService, id: string) {
  for (let i = 0; i < 20; i++) { const job = service.get(id); if (job.status !== 'running') return job; await new Promise<void>(resolve => setImmediate(resolve)) }
  throw new Error('Job did not complete')
}
test('monitoramento local inicia e para sem apresentar uma IA conectada', () => {
  const service = new AnalysisService(() => ({ rows: [], dataUpdatedAt: now.toISOString() }))
  service.start()
  try { const result = service.overview(); assert.ok(result.background.lastRunAt); assert.ok(result.background.nextRunAt); assert.equal(result.provider.connected, false); assert.equal(result.background.aiEnabled, false) }
  finally { service.stop() }
  assert.equal(service.overview().background.nextRunAt, null)
})
test('perguntas sem provedor não geram resposta fictícia; leitura por regras funciona em segundo plano', async () => {
  const service = new AnalysisService(() => ({ rows: [], dataUpdatedAt: now.toISOString() }))
  assert.throws(() => service.create({ question: 'Quais são os atrasos?' }), (error: unknown) => error instanceof ServiceError && error.statusCode === 503)
  const job = service.create()
  assert.equal(job.status, 'running')
  const result = await completed(service, job.id)
  assert.equal(result.status, 'completed')
  assert.equal(result.mode, 'rules')
  assert.match(result.text!, /Nenhum modelo de IA foi consultado/)
})
test('contrato de provedor recebe só o snapshot e falhas não vazam detalhes internos', async () => {
  let context = ''
  const provider: AnalysisProvider = { name: 'Fake provider for test', answer: async input => { context = JSON.stringify(input.snapshot); throw new Error('secret-api-key') } }
  const service = new AnalysisService(() => ({ rows: [row('private', 'missing')], dataUpdatedAt: now.toISOString() }), provider)
  const result = await completed(service, service.create({ question: 'Resuma o período.' }).id)
  assert.equal(result.status, 'failed')
  assert.equal(context.includes('private@example.com'), false)
  assert.equal(JSON.stringify(result).includes('secret-api-key'), false)
  assert.match(result.error!, /tente novamente/)
})

test('chat mantém as últimas respostas na mesma conversa e isola outras conversas', async () => {
  const histories: { role: string; content: string }[][] = []
  const service = new AnalysisService(() => ({ rows: [], dataUpdatedAt: now.toISOString() }), { name: 'Test', answer: async input => { histories.push(input.history); return 'Resposta de teste.' } })
  const first = service.create({ conversationId: 'conversation-one', question: 'Como estão os pedidos?' })
  await completed(service, first.id)
  await completed(service, service.create({ conversationId: 'conversation-one', question: 'E os envios?' }).id)
  await completed(service, service.create({ conversationId: 'conversation-two', question: 'Outra análise.' }).id)
  assert.deepEqual(histories[0], [])
  assert.deepEqual(histories[1].map(turn => [turn.role, turn.content]), [['user', 'Como estão os pedidos?'], ['assistant', 'Resposta de teste.']])
  assert.deepEqual(histories[2], [])
})
test('chat rejeita mensagens simultâneas na mesma conversa e identificadores inválidos', async () => {
  const service = new AnalysisService(() => ({ rows: [], dataUpdatedAt: now.toISOString() }), { name: 'Test', answer: async () => 'Resposta.' })
  assert.throws(() => service.create({ conversationId: {}, question: 'Olá' }), ServiceError)
  const first = service.create({ conversationId: 'conversation-one', question: 'Primeira pergunta.' })
  assert.throws(() => service.create({ conversationId: 'conversation-one', question: 'Segunda pergunta.' }), (error: unknown) => error instanceof ServiceError && error.statusCode === 409)
  await completed(service, first.id)
})
