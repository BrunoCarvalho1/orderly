import type { OrderRow } from '../shared/types.js'
import { defaultAnalysisScope, type AnalysisJob, type AnalysisOverview, type AnalysisSnapshot, type AnalysisChatTurn } from '../shared/analysis.js'
import { buildAnalysis, localAnalysisText, normalizeAnalysisScope } from './analysis.js'
import { ServiceError } from './errors.js'

/** Future providers receive only the aggregate snapshot, never the order repository. */
export interface AnalysisProvider {
  name: string
  answer(input: { question: string; snapshot: AnalysisSnapshot; history: AnalysisChatTurn[]; signal: AbortSignal }): Promise<string>
}
type Source = () => { rows: OrderRow[]; dataUpdatedAt: string }
export class AnalysisService {
  private jobs = new Map<string, AnalysisJob>()
  private lastRunAt: string | null = null
  private nextRunAt: string | null = null
  private backgroundError: string | null = null
  private backgroundSnapshot?: AnalysisSnapshot
  private timer?: ReturnType<typeof setInterval>
  private readonly source: Source
  private readonly provider?: AnalysisProvider
  constructor(source: Source, provider?: AnalysisProvider) { this.source = source; this.provider = provider }
  start() {
    if (this.timer) return
    this.tick()
    this.timer = setInterval(() => this.tick(), 60_000)
    this.timer.unref()
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = undefined; this.nextRunAt = null }
  onModuleDestroy() { this.stop() }
  private tick() {
    try { this.backgroundSnapshot = this.snapshot({ ...defaultAnalysisScope }); this.lastRunAt = new Date().toISOString(); this.backgroundError = null }
    catch { this.backgroundError = 'O monitoramento não conseguiu atualizar os indicadores. Tente atualizar a leitura.' }
    finally { this.nextRunAt = new Date(Date.now() + 60_000).toISOString() }
  }
  private snapshot(input: Record<string, unknown>) { const data = this.source(); return buildAnalysis(data.rows, input, data.dataUpdatedAt) }
  overview(input: Record<string, unknown> = {}): AnalysisOverview {
    const scope = normalizeAnalysisScope(input)
    const snapshot = scope.range === '7d' && scope.platform === 'all' && scope.supplier === 'all' && this.backgroundSnapshot ? this.backgroundSnapshot : this.snapshot(input)
    return { snapshot, provider: { connected: !!this.provider, name: this.provider?.name ?? null }, background: { lastRunAt: this.lastRunAt, nextRunAt: this.nextRunAt, intervalSeconds: 60, aiEnabled: false, error: this.backgroundError } }
  }
  create(input: { scope?: Record<string, unknown>; question?: unknown; conversationId?: unknown } = {}): AnalysisJob {
    if (!input || typeof input !== 'object' || Array.isArray(input) || (input.scope !== undefined && (!input.scope || typeof input.scope !== 'object' || Array.isArray(input.scope)))) throw new ServiceError(400, 'Informe os filtros da análise em formato válido.')
    const question = input.question === undefined ? '' : input.question
    if (input.conversationId !== undefined && (typeof input.conversationId !== 'string' || !/^[\w-]{8,100}$/.test(input.conversationId))) throw new ServiceError(400, 'Identificador da conversa inválido.')
    const conversationId = input.conversationId as string | undefined
    if (typeof question !== 'string' || question.length > 1200) throw new ServiceError(400, 'A pergunta deve ter até 1.200 caracteres.')
    if (question.trim() && !this.provider) throw new ServiceError(503, 'A IA ainda não foi conectada. Os indicadores e a leitura automática por regras já estão disponíveis.')
    if (conversationId && [...this.jobs.values()].some(job => job.conversationId === conversationId && job.status === 'running')) throw new ServiceError(409, 'Aguarde a resposta atual antes de continuar esta conversa.')
    for (const [id, job] of this.jobs) if (job.status !== 'running' && Date.now() - Date.parse(job.createdAt) > 3_600_000) this.jobs.delete(id)
    if ([...this.jobs.values()].filter(job => job.status === 'running').length >= 2) throw new ServiceError(429, 'Há análises em andamento. Aguarde a conclusão antes de iniciar outra.')
    if (this.jobs.size >= 50) { const oldest = [...this.jobs.values()].find(job => job.status !== 'running'); if (oldest) this.jobs.delete(oldest.id) }
    const snapshot = this.snapshot(input.scope ?? {})
    const job: AnalysisJob = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: 'running', mode: question.trim() ? 'ai' : 'rules', question: question.trim(), snapshot, ...(conversationId ? { conversationId } : {}) }
    this.jobs.set(job.id, job)
    void this.execute(job)
    return { ...job }
  }
  get(id: string): AnalysisJob { const job = this.jobs.get(id); if (!job) throw new ServiceError(404, 'Esta análise não está mais disponível. Inicie uma nova leitura.'); return { ...job } }
  private async execute(job: AnalysisJob) {
    // The work belongs to the server, so navigation does not cancel it.
    await new Promise<void>(resolve => setImmediate(resolve))
    const controller = new AbortController()
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      if (job.mode === 'ai') {
        const previous = job.conversationId ? [...this.jobs.values()].filter(item => item.id !== job.id && item.conversationId === job.conversationId && item.mode === 'ai' && item.status === 'completed' && item.text).slice(-6) : []
        const history: AnalysisChatTurn[] = previous.flatMap(item => [
          { role: 'user' as const, content: item.question, period: item.snapshot.period, platform: item.snapshot.scope.platform, supplier: item.snapshot.scope.supplier },
          { role: 'assistant' as const, content: item.text!.slice(0, 6000), period: item.snapshot.period, platform: item.snapshot.scope.platform, supplier: item.snapshot.scope.supplier },
        ])
        const answer = this.provider!.answer({ question: job.question, snapshot: structuredClone(job.snapshot), history: structuredClone(history), signal: controller.signal })
        const deadline = new Promise<never>((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(new Error('timeout')) }, 30_000) })
        const text = await Promise.race([answer, deadline])
        if (typeof text !== 'string' || !text.trim() || text.length > 20_000) throw new Error('Invalid provider result')
        job.text = text.trim()
      } else job.text = localAnalysisText(job.snapshot)
      job.status = 'completed'
    } catch { job.status = 'failed'; job.error = 'Não foi possível concluir a análise. Os dados do período foram preservados; tente novamente.' }
    finally { if (timeout) clearTimeout(timeout); job.completedAt = new Date().toISOString() }
  }
}
