import { issueStatuses, statusMeta, type OrderRow } from '../shared/types.js'
import type { AnalysisScope, AnalysisSnapshot, AnalysisPeriod, AnalysisGroup, AnalysisInsight } from '../shared/analysis.js'
import { ServiceError } from './errors.js'

const channels = ['all', 'Cartpanda', 'BuyGoods', 'ClickBank', 'Digistore24', 'JVZoo']
const suppliers = ['all', 'ShipOffers', 'RedRock']
const dayMs = 86_400_000
const dayKey = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

export function normalizeAnalysisScope(input: Record<string, unknown> = {}): AnalysisScope {
  const range = input.range ?? '7d', platform = input.platform ?? 'all', supplier = input.supplier ?? 'all'
  if (!['24h', '7d', '30d', 'custom'].includes(String(range)) || !channels.includes(String(platform)) || !suppliers.includes(String(supplier))) throw new ServiceError(400, 'Período, plataforma ou fornecedor inválido.')
  const scope: AnalysisScope = { range: range as AnalysisScope['range'], platform: String(platform), supplier: String(supplier) }
  if (range === 'custom') {
    for (const key of ['from', 'to'] as const) {
      const value = input[key]
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T12:00:00Z`)) || new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value) throw new ServiceError(400, 'Informe datas válidas para o início e o fim do período.')
      scope[key] = value
    }
    const duration = Date.parse(scope.to!) - Date.parse(scope.from!)
    if (duration < 0 || duration >= 366 * dayMs) throw new ServiceError(400, 'Escolha um período de até 366 dias, com o início anterior ou igual ao fim.')
  }
  return scope
}

export function analysisPeriod(scope: AnalysisScope, now: Date): AnalysisPeriod {
  if (scope.range === 'custom') {
    const from = new Date(`${scope.from}T00:00:00-03:00`)
    const to = new Date(Date.parse(`${scope.to}T00:00:00-03:00`) + dayMs)
    const format = (value: string) => value.split('-').reverse().join('/')
    return { from: from.toISOString(), to: to.toISOString(), label: `${format(scope.from!)} a ${format(scope.to!)}`, timeZone: 'America/Sao_Paulo' }
  }
  const days = scope.range === '24h' ? 1 : scope.range === '30d' ? 30 : 7
  return { from: new Date(now.getTime() - days * dayMs).toISOString(), to: now.toISOString(), label: scope.range === '24h' ? 'Últimas 24 horas' : `Últimos ${days} dias`, timeZone: 'America/Sao_Paulo' }
}

/** All records are aggregated before pagination. No customer, note or credential is returned. */
export function buildAnalysis(source: OrderRow[], input: Record<string, unknown>, dataUpdatedAt: string, now = new Date()): AnalysisSnapshot {
  const scope = normalizeAnalysisScope(input), period = analysisPeriod(scope, now)
  const scoped = source.filter(row => (scope.platform === 'all' || row.platform === scope.platform) && (scope.supplier === 'all' || row.supplier === scope.supplier))
  const times = scoped.map(row => Date.parse(row.createdAt)).filter(Number.isFinite)
  const first = times.length ? times.reduce((a, b) => Math.min(a, b)) : null, last = times.length ? times.reduce((a, b) => Math.max(a, b)) : null
  const from = Date.parse(period.from), to = Date.parse(period.to)
  const rows = scoped.filter(row => Date.parse(row.createdAt) >= from && Date.parse(row.createdAt) < to)
  const paid = rows.filter(row => row.payment === 'paid')
  const eligible = paid.filter(row => !['unverified', 'unmapped'].includes(row.assessment.status))
  const received = eligible.filter(row => row.assessment.fulfillmentIds.length > 0 && row.assessment.status !== 'mismatch').length
  const issues = paid.filter(row => issueStatuses.includes(row.assessment.status)).length
  const unverified = paid.filter(row => row.assessment.status === 'unverified').length
  const shipped = paid.filter(row => row.assessment.status === 'shipped').length
  function group(key: 'platform' | 'supplier' | 'productName'): AnalysisGroup[] {
    const groups = new Map<string, AnalysisGroup>()
    for (const row of rows) {
      const name = row[key]
      const entry = groups.get(name) ?? { name, total: 0, paid: 0, issues: 0, unverified: 0, shipped: 0 }
      entry.total++
      if (row.payment === 'paid') { entry.paid++; if (issueStatuses.includes(row.assessment.status)) entry.issues++; if (row.assessment.status === 'unverified') entry.unverified++; if (row.assessment.status === 'shipped') entry.shipped++ }
      groups.set(name, entry)
    }
    return [...groups.values()].sort((a, b) => b.issues - a.issues || b.total - a.total || a.name.localeCompare(b.name))
  }
  const statuses = Object.entries(statusMeta).map(([id, meta]) => ({ id, label: meta.label, count: rows.filter(row => row.assessment.status === id).length }))
  const daily = new Map<string, { date: string; orders: number; issues: number; unverified: number }>()
  for (let time = from; time < to; time += dayMs) { const date = dayKey(new Date(time)); daily.set(date, { date, orders: 0, issues: 0, unverified: 0 }) }
  // Rolling intervals can include a partial final calendar day.
  const lastDay = dayKey(new Date(to - 1)); if (!daily.has(lastDay)) daily.set(lastDay, { date: lastDay, orders: 0, issues: 0, unverified: 0 })
  for (const row of rows) {
    const date = dayKey(new Date(row.createdAt)), entry = daily.get(date)!
    entry.orders++; if (row.payment === 'paid' && issueStatuses.includes(row.assessment.status)) entry.issues++; if (row.assessment.status === 'unverified') entry.unverified++
  }
  const partialHistory = first !== null && from < first
  const insights: AnalysisInsight[] = []
  if (!rows.length) insights.push({ id: 'empty', tone: 'neutral', title: 'Sem pedidos neste recorte', description: 'Ajuste o período ou os canais. A ausência de registros não comprova que não houve vendas na plataforma.' })
  if (unverified) insights.push({ id: 'coverage', tone: 'warning', title: 'Confira a coleta antes de concluir ausências', description: `${unverified.toLocaleString('pt-BR')} pedidos pagos estão sem confirmação atual do fornecedor. Eles não foram contados como pedidos ausentes.`, status: 'unverified' })
  if (issues) insights.push({ id: 'issues', tone: 'danger', title: 'Há exceções que merecem revisão', description: `${issues.toLocaleString('pt-BR')} pedidos pagos apresentam ausência, atraso, envio parcial, itens divergentes ou SKU sem vínculo. Priorize a conferência dessas evidências.`, status: 'issues' })
  const labels = statuses.find(row => row.id === 'tracking')!.count
  if (labels) insights.push({ id: 'labels', tone: 'warning', title: 'Etiqueta criada ainda não confirma despacho', description: `${labels.toLocaleString('pt-BR')} pedidos têm etiqueta informada. Confira a postagem antes de tratá-los como enviados.`, status: 'tracking' })
  if (rows.length && !issues && !unverified) insights.push({ id: 'clear', tone: 'success', title: 'Sem exceções identificadas pelas regras', description: 'O recorte não apresentou divergências nas verificações disponíveis. Isso não confirma entrega ao cliente nem todos os cenários de integração.' })
  const limitations = ['Pedidos, produtos e rastreios desta base são de demonstração.', 'O período usa a data de criação do pedido e horários de Brasília.', 'Despacho informado não significa entrega ao cliente. Não há dados de receita, custo, lucro ou conversão nesta base.']
  if (partialHistory) limitations.push('O período começa antes do primeiro registro disponível. Dias sem registros não comprovam ausência de vendas; a base atual não permite comparar períodos completos com segurança.')
  return { scope, period, evaluatedAt: now.toISOString(), dataUpdatedAt, demo: true, availableHistory: { from: first === null ? null : new Date(first).toISOString(), to: last === null ? null : new Date(last).toISOString() }, partialHistory,
    totals: { orders: rows.length, paid: paid.length, issues, unverified, shipped, received, eligible: eligible.length, receiptRate: eligible.length ? Math.round(received / eligible.length * 1000) / 10 : null },
    statuses, platforms: group('platform'), suppliers: group('supplier'), products: group('productName'), daily: [...daily.values()], insights, limitations }
}

export function localAnalysisText(snapshot: AnalysisSnapshot): string {
  const t = snapshot.totals
  return [`Leitura automática por regras · ${snapshot.period.label}.`, `Foram encontrados ${t.orders.toLocaleString('pt-BR')} pedidos, dos quais ${t.paid.toLocaleString('pt-BR')} têm pagamento aprovado. ${t.shipped.toLocaleString('pt-BR')} têm despacho completo informado.`, ...snapshot.insights.map(item => `${item.title}: ${item.description}`), 'Esta leitura foi calculada pelo sistema. Nenhum modelo de IA foi consultado.'].join('\n\n')
}
