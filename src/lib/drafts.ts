export interface NoteDraft { content: string; requestId: string; submittedContent: string }
type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const empty = (): NoteDraft => ({ content: '', requestId: '', submittedContent: '' })
const memory = new Map<string, NoteDraft>()
function storage(): DraftStorage | undefined { try { return typeof sessionStorage === 'undefined' ? undefined : sessionStorage } catch { return undefined } }
const key = (id: string) => `orderly:draft:v1:${id}`
export function readDraft(id: string, target = storage()): NoteDraft {
  if (memory.has(id)) return { ...memory.get(id)! }
  try {
    const value = JSON.parse(target?.getItem(key(id)) || 'null')
    return value && typeof value.content === 'string' ? { content: value.content.slice(0, 2000), requestId: typeof value.requestId === 'string' && /^[\w-]{8,100}$/.test(value.requestId) ? value.requestId : '', submittedContent: typeof value.submittedContent === 'string' ? value.submittedContent.slice(0, 2000) : '' } : empty()
  } catch { return empty() }
}
export function saveDraft(id: string, draft: NoteDraft, target = storage()): boolean {
  if (draft.content) memory.set(id, { ...draft }); else memory.delete(id)
  if (!target) return false
  try { if (!draft.content) target.removeItem(key(id)); else target.setItem(key(id), JSON.stringify(draft)); return true } catch { return false }
}
