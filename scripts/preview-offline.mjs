import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { OrderService, ServiceError } from '../server/service.js'
import { AnalysisService } from '../server/analysis-worker.js'
import { statusMeta } from '../shared/types.js'

// Serve the compiled Vue UI when available, with a dependency-free fallback.
// Both interfaces exercise the same domain service; no collection runs here.
const service = new OrderService()
const analysis = new AnalysisService(() => service.analysisSource())
analysis.start()
const port = Number(process.env.PREVIEW_PORT || 4173)
const builtFrontend = existsSync('dist/index.html')
const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
const assets = new Map([
  ['/', ['preview/index.html', 'text/html; charset=utf-8']],
  ['/preview.js', ['preview/preview.js', 'text/javascript; charset=utf-8']],
  ['/preview.css', ['src/styles.css', 'text/css; charset=utf-8']],
  ['/favicon.svg', ['public/favicon.svg', 'image/svg+xml']],
  ['/theme-init.js', ['public/theme-init.js', 'text/javascript; charset=utf-8']],
  ['/shared/ux.js', ['shared/ux.ts', 'text/javascript; charset=utf-8']],
  ['/shared/types.js', ['shared/types.ts', 'text/javascript; charset=utf-8']],
  ['/shared/drafts.js', ['src/lib/drafts.ts', 'text/javascript; charset=utf-8']],
  ['/shared/api.js', ['src/lib/api.ts', 'text/javascript; charset=utf-8']],
  ['/shared/integrations.js', ['shared/integrations.ts', 'text/javascript; charset=utf-8']],
  ['/integration-ui.js', ['preview/integrations.js', 'text/javascript; charset=utf-8']],
])
async function body(req) {
  let buffer = ''
  for await (const chunk of req) { buffer += chunk; if (Buffer.byteLength(buffer) > 32_768) throw new ServiceError(413, 'Conteúdo muito grande.') }
  try { const parsed = buffer ? JSON.parse(buffer) : {}; if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error(); return parsed } catch { throw new ServiceError(400, 'Corpo da solicitação inválido.') }
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  const json = (value, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)) }
  try {
    const origin = req.headers.origin
    if (req.method !== 'GET' && origin && origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`) throw new ServiceError(403, 'Origem não permitida.')
    const filters = Object.fromEntries(url.searchParams)
    if (req.method === 'GET') {
      if (url.pathname === '/api/health') return json({ ok: true, demo: true, preview: true, uiContract: 3 })
      if (url.pathname === '/api/dashboard') return json(service.dashboard(filters))
      if (url.pathname === '/api/analysis') return json(analysis.overview(filters))
      const analysisJob = url.pathname.match(/^\/api\/analysis\/jobs\/([^/]+)$/)
      if (analysisJob) return json(analysis.get(decodeURIComponent(analysisJob[1])))
      if (url.pathname === '/api/orders') return json(service.list(filters))
      if (url.pathname === '/api/connections') return json(service.connections())
      if (url.pathname === '/api/products') return json(service.products(filters))
      if (url.pathname === '/api/meta') return json(statusMeta)
      const detail = url.pathname.match(/^\/api\/orders\/([^/]+)$/)
      if (detail) return json(service.detail(decodeURIComponent(detail[1])))
      if (builtFrontend && (url.pathname === '/' || /^\/assets\/[a-zA-Z0-9_.-]+$/.test(url.pathname))) {
        const file = url.pathname === '/' ? 'dist/index.html' : `dist${url.pathname}`
        const type = file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : null
        if (!type || !existsSync(file)) return json({ message: 'Arquivo não encontrado.' }, 404)
        res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': contentSecurityPolicy })
        return res.end(readFileSync(file))
      }
      if (assets.has(url.pathname)) {
        const [file, type] = assets.get(url.pathname)
        let source = readFileSync(file, 'utf8')
        if (file.endsWith('.ts')) source = stripTypeScriptTypes(source, { mode: 'strip' })
        if (file.endsWith('.css')) source = source.replace(/^@import .*;$/gm, '') + '\n' + readFileSync('src/theme.css', 'utf8')
        res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" })
        return res.end(source)
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/reconcile') return json(service.refresh())
    if (req.method === 'POST' && url.pathname === '/api/analysis/jobs') {
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) throw new ServiceError(415, 'Envie os dados em formato JSON.')
      return json(analysis.create(await body(req)), 202)
    }
    if (req.method === 'POST' && url.pathname === '/api/connections') return json(service.saveConnection(await body(req)), 201)
    const integrationAction = url.pathname.match(/^\/api\/connections\/([^/]+)(?:\/(test|status))?$/)
    if (integrationAction) {
      const id = decodeURIComponent(integrationAction[1])
      if (req.method === 'PATCH' && !integrationAction[2]) return json(service.saveConnection(await body(req), id))
      if (req.method === 'PATCH' && integrationAction[2] === 'status') return json(service.pauseConnection(id, (await body(req)).paused))
      if (req.method === 'POST' && integrationAction[2] === 'test') return json(await service.testConnection(id))
    }
    const note = url.pathname.match(/^\/api\/orders\/([^/]+)\/notes$/)
    if (req.method === 'POST' && note) { const value = await body(req); return json(service.addNote(decodeURIComponent(note[1]), value.content, value.requestId), 201) }
    const review = url.pathname.match(/^\/api\/orders\/([^/]+)\/review$/)
    if (req.method === 'PATCH' && review) return json(service.review(decodeURIComponent(review[1]), (await body(req)).reviewed))
    json({ message: 'Recurso não encontrado.' }, 404)
  } catch (error) { json({ message: error instanceof ServiceError ? error.message : 'Não foi possível processar a operação.' }, error instanceof ServiceError ? error.statusCode : 500); if (!(error instanceof ServiceError)) console.error(error) }
})
server.listen(port, '127.0.0.1', () => console.log(`Orderly local: http://127.0.0.1:${port}\nInterface: ${builtFrontend ? 'Vue + shadcn-vue' : 'prévia sem dependências'}. Pedidos de exemplo; cadastro e validação de integrações disponíveis. Use Ctrl+C para encerrar.`))
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { analysis.stop(); server.close(() => process.exit(0)) })
