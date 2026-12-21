export type AnalysisRange = '24h' | '7d' | '30d' | 'custom'
export interface AnalysisScope { range: AnalysisRange; from?: string; to?: string; platform: string; supplier: string }
export interface AnalysisPeriod { from: string; to: string; label: string; timeZone: 'America/Sao_Paulo' }
export interface AnalysisGroup { name: string; total: number; paid: number; issues: number; unverified: number; shipped: number }
export interface AnalysisInsight { id: string; tone: 'warning' | 'danger' | 'success' | 'neutral'; title: string; description: string; status?: string }
export interface AnalysisSnapshot {
  scope: AnalysisScope; period: AnalysisPeriod; evaluatedAt: string; dataUpdatedAt: string; demo: true
  availableHistory: { from: string | null; to: string | null }; partialHistory: boolean
  totals: { orders: number; paid: number; issues: number; unverified: number; shipped: number; received: number; eligible: number; receiptRate: number | null }
  statuses: { id: string; label: string; count: number }[]
  platforms: AnalysisGroup[]; suppliers: AnalysisGroup[]; products: AnalysisGroup[]
  daily: { date: string; orders: number; issues: number; unverified: number }[]
  insights: AnalysisInsight[]; limitations: string[]
}
export interface AnalysisJob {
  conversationId?: string
  id: string; createdAt: string; completedAt?: string; status: 'running' | 'completed' | 'failed'
  mode: 'rules' | 'ai'; question: string; snapshot: AnalysisSnapshot; text?: string; error?: string
}
export interface AnalysisChatTurn { role: 'user' | 'assistant'; content: string; period: AnalysisPeriod; platform: string; supplier: string }
export interface AnalysisOverview {
  snapshot: AnalysisSnapshot
  provider: { connected: boolean; name: string | null }
  background: { lastRunAt: string | null; nextRunAt: string | null; intervalSeconds: number; aiEnabled: boolean; error: string | null }
}
export const defaultAnalysisScope: AnalysisScope = { range: '7d', platform: 'all', supplier: 'all' }
