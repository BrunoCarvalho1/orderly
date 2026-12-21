import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api, ApiError } from '../src/lib/api.js'

test('erro HTTP preserva mensagem útil e código de resposta', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Não foi possível salvar.' }), { status: 503 })
  try { await assert.rejects(api('/test'), (error: unknown) => error instanceof ApiError && error.status === 503 && error.message === 'Não foi possível salvar.') } finally { globalThis.fetch = original }
})
test('falha de conexão recebe mensagem compreensível', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  try { await assert.rejects(api('/test'), /Não foi possível acessar o servidor/) } finally { globalThis.fetch = original }
})
test('solicitação sem resposta termina e permite nova tentativa', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }))
  try { await assert.rejects(api('/test', { timeoutMs: 15 }), /demorou além do esperado/) } finally { globalThis.fetch = original }
})
test('cancelamento por navegação não vira aviso falso de conexão', async () => {
  const original = globalThis.fetch
  globalThis.fetch = async (_url, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }))
  try { const controller = new AbortController(); const result = api('/test', { signal: controller.signal }); controller.abort(); await assert.rejects(result, (error: unknown) => error instanceof DOMException && error.name === 'AbortError') } finally { globalThis.fetch = original }
})
