import { reactive } from 'vue'
import { defaultAnalysisScope, type AnalysisScope } from '../../shared/analysis'

export interface ChatExchange {
  id: string; question: string; createdAt: string; scope: AnalysisScope; period: string
  status: 'submitting' | 'running' | 'completed' | 'failed'; jobId?: string; text?: string; error?: string
}
export interface ChatConversation { id: string; title: string; draft: string; exchanges: ChatExchange[] }
export const newChat = (): ChatConversation => ({ id: crypto.randomUUID(), title: 'Nova conversa', draft: '', exchanges: [] })
const initial = newChat()
// Session memory only: switching pages preserves messages, pending jobs and drafts.
export const analysisState = reactive({
  scope: { ...defaultAnalysisScope } as AnalysisScope,
  conversations: [initial] as ChatConversation[],
  activeConversationId: initial.id,
})
