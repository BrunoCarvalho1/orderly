export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) { super(message); this.status = status; this.name = 'ApiError' }
}
export async function api<T>(path: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 15_000, ...request } = options
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
  const cancel = () => controller.abort(request.signal?.reason)
  if (request.signal?.aborted) cancel()
  request.signal?.addEventListener('abort', cancel, { once: true })
  const headers = new Headers(request.headers)
  if (request.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  try {
    const response = await fetch(`/api${path}`, { ...request, headers, signal: controller.signal })
    if (!response.ok) {
      let message = 'Não foi possível concluir a solicitação. Tente novamente.'
      try { const error = await response.json(); if (typeof error?.message === 'string') message = error.message } catch { /* fallback */ }
      throw new ApiError(message, response.status)
    }
    try { return await response.json() } catch (error) { if (controller.signal.aborted) throw error; throw new ApiError('A resposta recebida está incompleta. Tente novamente.', 502) }
  } catch (error) {
    if (request.signal?.aborted) throw error
    if (error instanceof ApiError) throw error
    if (timedOut) throw new ApiError('A solicitação demorou além do esperado. Seus dados em edição foram mantidos; tente novamente.')
    throw new ApiError('Não foi possível acessar o servidor. Verifique a conexão e tente novamente.')
  } finally { clearTimeout(timer); request.signal?.removeEventListener('abort', cancel) }
}
export function queryString(filters: Record<string, unknown>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '' && value !== 'all') params.set(key, String(value))
  return params.toString()
}
