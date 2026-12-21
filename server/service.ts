import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createDemoData, platforms } from './demo-data.js'
import { reconcile, referenceKey } from './reconcile.js'
import { issueStatuses, receivedStatuses } from '../shared/types.js'
import { normalizeFilters } from '../shared/ux.js'
import { IntegrationService } from './integrations.js'
import { ServiceError } from './errors.js'
export { ServiceError } from './errors.js'
import type { IntegrationInput } from '../shared/integrations.js'
import type { Dashboard, Fulfillment, Note, OrderDetail, OrderFilters, OrderList, OrderRow } from '../shared/types.js'

type WorkspaceState = { notes: Note[]; reviewed: Record<string, boolean> }
export class OrderService {
  private data = createDemoData()
  private updatedAt = new Date().toISOString()
  private file: string
  private workspace: WorkspaceState = { notes: [], reviewed: {} }
  private workspaceWarning?: string
  private fulfillmentIndex = new Map<string, Fulfillment[]>()
  private integrationService: IntegrationService

  constructor(workspaceFile = resolve('.local/demo-workspace.json')) {
    this.file = workspaceFile
    this.integrationService = new IntegrationService(resolve(dirname(workspaceFile), 'integrations.json'))
    if (existsSync(this.file)) {
      try {
        const saved = JSON.parse(readFileSync(this.file, 'utf8'))
        if (!Array.isArray(saved.notes) || !saved.notes.every((n: Note) => n && typeof n.id === 'string' && typeof n.orderId === 'string' && typeof n.content === 'string' && typeof n.createdAt === 'string' && typeof n.author === 'string') || !saved.reviewed || Array.isArray(saved.reviewed) || typeof saved.reviewed !== 'object' || !Object.values(saved.reviewed).every(v => typeof v === 'boolean')) throw new Error('Formato inválido.')
        this.workspace = saved
      } catch { this.workspaceWarning = 'O histórico local não pôde ser lido. Anotações e revisão estão temporariamente indisponíveis para preservar os dados existentes.' }
    }
    for (const f of this.data.fulfillments) {
      const key = referenceKey({ platform: f.platform, accountId: f.accountId, externalId: f.salesOrderId })
      this.fulfillmentIndex.set(key, [...(this.fulfillmentIndex.get(key) ?? []), f])
    }
  }
  private persist(next: WorkspaceState) {
    if (this.workspaceWarning) throw new ServiceError(503, this.workspaceWarning)
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      writeFileSync(`${this.file}.tmp`, JSON.stringify(next, null, 2), 'utf8')
      renameSync(`${this.file}.tmp`, this.file)
      this.workspace = next
    } catch { throw new ServiceError(503, 'Não foi possível salvar no workspace local. A alteração não foi confirmada; tente novamente.') }
  }
  private rows(): OrderRow[] {
    const now = new Date()
    return this.data.sales.map(sale => ({ ...sale,
      assessment: reconcile(sale, this.fulfillmentIndex.get(referenceKey(sale)) ?? [], this.data.mappings.find(m => m.platform === sale.platform && m.accountId === sale.accountId && m.salesSku === sale.sku && m.supplier === sale.supplier), this.data.coverage[sale.supplier], now),
      reviewed: this.workspace.reviewed[sale.id] ?? false,
    }))
  }
  private filtered(input: OrderFilters, includeStatus = true, source = this.rows(), now = Date.now()) {
    const filters = normalizeFilters(input)
    const search = (filters.search ?? '').trim().toLocaleLowerCase('pt-BR')
    const hours = filters.range === '24h' ? 24 : filters.range === '48h' ? 48 : 168
    const since = now - hours * 3_600_000
    return source.filter(r => {
      if (Date.parse(r.createdAt) < since) return false
      if (filters.platform && filters.platform !== 'all' && r.platform !== filters.platform) return false
      if (filters.supplier && filters.supplier !== 'all' && r.supplier !== filters.supplier) return false
      if (filters.accountId && r.accountId !== filters.accountId) return false
      if (filters.sku && r.sku !== filters.sku) return false
      if (filters.payment !== 'all' && r.payment !== filters.payment) return false
      if (search && ![r.externalId, r.customer, r.email, r.productName, r.sku].some(v => v.toLocaleLowerCase('pt-BR').includes(search))) return false
      if (includeStatus && filters.status && filters.status !== 'all') {
        if (filters.status === 'issues') { if (!issueStatuses.includes(r.assessment.status)) return false }
        else if (filters.status === 'received') { if (!receivedStatuses.includes(r.assessment.status)) return false }
        else if (r.assessment.status !== filters.status) return false
      }
      return true
    })
  }
  list(input: OrderFilters): OrderList {
    const filters = normalizeFilters(input)
    const source = this.rows(), now = Date.now()
    const base = this.filtered(filters, false, source, now)
    const rows = this.filtered(filters, true, base, now)
    const direction = filters.direction === 'asc' ? 1 : -1
    rows.sort((a, b) => {
      const field = filters.sort === 'age' ? 'age' : filters.sort === 'id' ? 'id' : 'date'
      if (field === 'age') return (a.assessment.ageHours - b.assessment.ageHours) * direction
      if (field === 'id') return a.externalId.localeCompare(b.externalId) * direction
      return (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * direction
    })
    const size = Number(filters.pageSize)
    const pageSize = [10, 20, 50].includes(size) ? size : 10
    const requested = Number(filters.page)
    const page = Math.max(1, Math.min(Number.isFinite(requested) ? Math.floor(requested) : 1, Math.max(1, Math.ceil(rows.length / pageSize))))
    return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize,
      facets: { all: base.length, issues: base.filter(r => issueStatuses.includes(r.assessment.status)).length, shipped: base.filter(r => r.assessment.status === 'shipped').length, unverified: base.filter(r => r.assessment.status === 'unverified').length },
      warnings: [...new Set(rows.filter(r => r.assessment.status === 'unverified').map(r => r.supplier))].map(name => `${name}: coleta desatualizada ou sem cobertura suficiente. Estes pedidos aguardam verificação, sem confirmação de ausência.`), updatedAt: this.updatedAt, demo: true }
  }
  dashboard(filters: OrderFilters): Dashboard {
    const all = this.filtered({ ...filters, status: 'all' })
    const rows = all.filter(r => r.payment === 'paid')
    const eligible = rows.filter(r => !['unverified', 'unmapped'].includes(r.assessment.status))
    const healthy = eligible.filter(r => r.assessment.fulfillmentIds.length && r.assessment.status !== 'mismatch').length
    const days = new Map<string, { day: string; label: string; received: number; orders: number }>()
    const numberDays = filters.range === '24h' ? 2 : filters.range === '48h' ? 3 : 8
    for (let d = numberDays - 1; d >= 0; d--) {
      const date = new Date(Date.now() - d * 86_400_000)
      const key = date.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
      days.set(key, { day: key, label: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }), received: 0, orders: 0 })
    }
    for (const row of rows) {
      const key = new Date(row.createdAt).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
      const day = days.get(key)
      if (day) { day.orders++; if (!['unverified', 'unmapped', 'mismatch'].includes(row.assessment.status) && row.assessment.fulfillmentIds.length) day.received++ }
    }
    const issues = rows.filter(r => issueStatuses.includes(r.assessment.status))
    return { total: all.length, issues: issues.length, pending: rows.filter(r => r.assessment.status === 'pending' || r.assessment.status === 'processing').length,
      unverified: rows.filter(r => r.assessment.status === 'unverified').length, healthy, eligible: eligible.length, rate: eligible.length ? Math.round(healthy / eligible.length * 1000) / 10 : 0,
      series: [...days.values()], platforms: platforms.map(name => {
        const subset = rows.filter(r => r.platform === name)
        const verified = subset.filter(r => !['unverified', 'unmapped'].includes(r.assessment.status))
        const ok = verified.filter(r => r.assessment.fulfillmentIds.length && r.assessment.status !== 'mismatch').length
        return { name, total: subset.length, issues: subset.filter(r => issueStatuses.includes(r.assessment.status)).length, eligible: verified.length, rate: verified.length ? Math.round(ok / verified.length * 1000) / 10 : 0 }
      }), priority: issues.sort((a, b) => Number(a.reviewed) - Number(b.reviewed) || b.assessment.ageHours - a.assessment.ageHours).slice(0, 6), updatedAt: this.updatedAt, demo: true }
  }
  detail(id: string): OrderDetail {
    const order = this.rows().find(r => r.id === id)
    if (!order) throw new ServiceError(404, 'Pedido não encontrado.')
    return { order, mapping: this.data.mappings.find(m => m.platform === order.platform && m.accountId === order.accountId && m.salesSku === order.sku && m.supplier === order.supplier), fulfillments: this.fulfillmentIndex.get(referenceKey(order)) ?? [], notes: this.workspace.notes.filter(n => n.orderId === id), sourceHealth: this.data.coverage[order.supplier], workspaceWarning: this.workspaceWarning }
  }
  connections() { return this.integrationService.overview() }
  analysisSource() { return { rows: this.rows(), dataUpdatedAt: this.updatedAt } }
  saveConnection(input: IntegrationInput, id?: string) { return this.integrationService.save(input, id) }
  testConnection(id: string) { return this.integrationService.test(id) }
  pauseConnection(id: string, paused: unknown) { return this.integrationService.pause(id, paused) }
  products(filters: OrderFilters = {}) {
    const rows = this.filtered({ range: filters.range })
    return { items: this.data.mappings.map(m => {
      const related = rows.filter(r => r.platform === m.platform && r.accountId === m.accountId && r.sku === m.salesSku && r.supplier === m.supplier)
      return { ...m, accountName: this.data.sales.find(s => s.platform === m.platform && s.accountId === m.accountId)?.accountName ?? m.accountId, orders: related.length, verified: related.filter(r => receivedStatuses.includes(r.assessment.status)).length, awaiting: related.filter(r => r.assessment.status === 'unverified').length }
    }), unmapped: rows.filter(r => r.assessment.status === 'unmapped').length, demo: true }
  }
  refresh() { this.updatedAt = new Date().toISOString(); return { updatedAt: this.updatedAt, demo: true, message: 'Pedidos de demonstração reavaliados. Nenhuma plataforma externa foi consultada.' } }
  addNote(id: string, content: unknown, requestId?: unknown) {
    this.detail(id)
    if (typeof content !== 'string' || !content.trim() || content.trim().length > 2000) throw new ServiceError(400, 'Escreva uma anotação de 1 a 2.000 caracteres.')
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[\w-]{8,100}$/.test(requestId))) throw new ServiceError(400, 'Identificador da tentativa inválido.')
    const existing = requestId && this.workspace.notes.find(n => n.orderId === id && n.requestId === requestId)
    if (existing) { if (existing.content !== content.trim()) throw new ServiceError(409, 'Esta tentativa já foi usada para outra anotação.'); return existing }
    const note: Note = { id: crypto.randomUUID(), orderId: id, content: content.trim(), createdAt: new Date().toISOString(), author: 'Equipe · demonstração', ...(requestId ? { requestId: requestId as string } : {}) }
    this.persist({ ...this.workspace, notes: [...this.workspace.notes, note] }); return note
  }
  review(id: string, reviewed: unknown) {
    this.detail(id)
    if (typeof reviewed !== 'boolean') throw new ServiceError(400, 'O estado de revisão deve ser verdadeiro ou falso.')
    this.persist({ ...this.workspace, reviewed: { ...this.workspace.reviewed, [id]: reviewed } }); return { id, reviewed }
  }
}
