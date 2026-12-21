import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { OrderService, ServiceError } from '../server/service.js'

function workspace() {
  const directory = mkdtempSync(join(tmpdir(), 'orderly-test-'))
  const file = join(directory, 'workspace.json')
  return { service: new OrderService(file), file, cleanup: () => {
    // Only remove the exact temporary directory created above.
    if (!resolve(directory).startsWith(resolve(tmpdir()) + '\\') && !resolve(directory).startsWith(resolve(tmpdir()) + '/')) throw new Error('Diretório temporário inesperado.')
    rmSync(directory, { recursive: true, force: true })
  } }
}
test('indicadores, facetas e lista utilizam a mesma população', () => {
  const { service, cleanup } = workspace()
  try {
    const list = service.list({ range: '7d' })
    const dashboard = service.dashboard({ range: '7d' })
    assert.equal(list.total, 1260)
    assert.equal(dashboard.total, list.total)
    assert.equal(dashboard.issues, list.facets.issues)
    assert.equal(dashboard.unverified, list.facets.unverified)
    assert.equal(service.list({ status: 'received', range: '7d' }).total, dashboard.healthy)
    assert.equal(dashboard.series.reduce((sum, day) => sum + day.orders, 0), dashboard.platforms.reduce((sum, platform) => sum + platform.total, 0))
  } finally { cleanup() }
})
test('paginação é limitada e filtra antes de contar', () => {
  const { service, cleanup } = workspace()
  try {
    const first = service.list({ page: 1, pageSize: 10, platform: 'Cartpanda' })
    const second = service.list({ page: 2, pageSize: 10, platform: 'Cartpanda' })
    assert.equal(first.total, 315)
    assert.equal(first.items.length, 10)
    assert.equal(second.items.some(row => first.items.some(other => row.id === other.id)), false)
    const last = service.list({ page: 9999, pageSize: 20, platform: 'Cartpanda' })
    assert.equal(last.page, 16)
    assert.equal(last.items.length, 15)
    assert.equal(service.list({ search: 'termo-que-nao-existe' }).total, 0)
  } finally { cleanup() }
})
test('filtro do fornecedor sem coleta só retorna exclusão ou verificação pendente', () => {
  const { service, cleanup } = workspace()
  try {
    const rows = service.list({ supplier: 'RedRock', pageSize: 50 }).items
    assert.equal(rows.every(row => ['unverified', 'excluded'].includes(row.assessment.status)), true)
    assert.equal(service.list({ supplier: 'RedRock', status: 'missing' }).total, 0)
  } finally { cleanup() }
})
test('anotação e revisão persistem sem alterar a avaliação logística', () => {
  const { service, file, cleanup } = workspace()
  try {
    const row = service.list({ status: 'issues' }).items[0]!
    const original = row.assessment.status
    service.addNote(row.id, '  Conferir com o fornecedor.  ')
    service.review(row.id, true)
    const restarted = new OrderService(file)
    const detail = restarted.detail(row.id)
    assert.equal(detail.notes[0]!.content, 'Conferir com o fornecedor.')
    assert.equal(detail.order.reviewed, true)
    assert.equal(detail.order.assessment.status, original)
    assert.ok(readFileSync(file, 'utf8').includes('Conferir com o fornecedor.'))
  } finally { cleanup() }
})
test('validação rejeita corpo inválido e identificadores inexistentes', () => {
  const { service, cleanup } = workspace()
  try {
    assert.throws(() => service.addNote('sale-0', ''), (error: unknown) => error instanceof ServiceError && error.statusCode === 400)
    assert.throws(() => service.addNote('sale-0', 'x'.repeat(2001)), ServiceError)
    assert.throws(() => service.review('sale-0', 'true'), ServiceError)
    assert.throws(() => service.detail('inexistente'), (error: unknown) => error instanceof ServiceError && error.statusCode === 404)
  } finally { cleanup() }
})

test('atalho exato de produto e período corresponde aos contadores da equivalência', () => {
  const { service, cleanup } = workspace()
  try {
    for (const range of ['24h', '7d']) for (const mapping of service.products({ range }).items) {
      const scope = { range, platform: mapping.platform, accountId: mapping.accountId, supplier: mapping.supplier, sku: mapping.salesSku }
      assert.equal(service.list(scope).total, mapping.orders)
      assert.equal(service.list({ ...scope, status: 'received' }).total, mapping.verified)
      assert.equal(service.list({ ...scope, status: 'unverified' }).total, mapping.awaiting)
    }
    assert.equal(service.list({ sku: 'VITA' }).total, 0, 'SKU exato não corresponde a prefixos')
    assert.equal(service.list({ sku: 'VITA-3', accountId: 'outra-conta' }).total, 0)
    assert.equal(service.products({ range: '7d' }).unmapped, service.list({ range: '7d', status: 'unmapped' }).total)
  } finally { cleanup() }
})
test('contador por canal abre somente a mesma população de pedidos pagos', () => {
  const { service, cleanup } = workspace()
  try {
    const dashboard = service.dashboard({ range: '24h' })
    for (const platform of dashboard.platforms) assert.equal(service.list({ range: '24h', platform: platform.name, payment: 'paid' }).total, platform.total)
  } finally { cleanup() }
})
test('repetir uma tentativa de anotação não duplica a escrita', () => {
  const { service, file, cleanup } = workspace()
  try {
    const key = 'request-note-12345678'
    const note = service.addNote('sale-0', 'Conferir o kit.', key)
    assert.equal(service.addNote('sale-0', 'Conferir o kit.', key).id, note.id)
    const restarted = new OrderService(file)
    assert.equal(restarted.addNote('sale-0', 'Conferir o kit.', key).id, note.id)
    assert.equal(restarted.detail('sale-0').notes.length, 1)
    assert.throws(() => restarted.addNote('sale-0', 'Outro conteúdo.', key), (error: unknown) => error instanceof ServiceError && error.statusCode === 409)
  } finally { cleanup() }
})
test('histórico ilegível é preservado e bloqueia gravações, com aviso no detalhe', () => {
  const { file, cleanup } = workspace()
  try {
    const original = '{conteudo-incompleto'
    writeFileSync(file, original)
    const service = new OrderService(file)
    assert.ok(service.detail('sale-0').workspaceWarning)
    assert.throws(() => service.addNote('sale-0', 'Teste.'), (error: unknown) => error instanceof ServiceError && error.statusCode === 503)
    assert.throws(() => service.review('sale-0', true), ServiceError)
    assert.equal(readFileSync(file, 'utf8'), original)
    assert.equal(service.detail('sale-0').notes.length, 0)
    assert.equal(service.detail('sale-0').order.reviewed, false)
  } finally { cleanup() }
})
test('falha de escrita não confirma anotação ou revisão apenas em memória', () => {
  const { file, cleanup } = workspace()
  try {
    writeFileSync(file, 'Arquivo que impede a criação de um diretório.')
    const service = new OrderService(join(file, 'notes.json'))
    assert.throws(() => service.addNote('sale-0', 'Não pode ser confirmada.'), (error: unknown) => error instanceof ServiceError && error.statusCode === 503)
    assert.throws(() => service.review('sale-0', true), ServiceError)
    assert.equal(service.detail('sale-0').notes.length, 0)
    assert.equal(service.detail('sale-0').order.reviewed, false)
  } finally { cleanup() }
})
