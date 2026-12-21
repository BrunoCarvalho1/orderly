import 'reflect-metadata'
import { Body, Catch, Controller, Get, Inject, Module, Param, Patch, Post, Query } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { OrderService, ServiceError } from './service.js'
import { AnalysisService } from './analysis-worker.js'
import type { OrderFilters } from '../shared/types.js'
import type { IntegrationInput } from '../shared/integrations.js'
import type { IncomingMessage } from 'node:http'

@Controller('api')
class OrdersController {
  constructor(@Inject(OrderService) private readonly service: OrderService, @Inject(AnalysisService) private readonly analysis: AnalysisService) {}
  @Get('analysis') analysisOverview(@Query() query: Record<string, unknown>) { return this.analysis.overview(query) }
  @Post('analysis/jobs') createAnalysis(@Body() body: { scope?: Record<string, unknown>; question?: unknown; conversationId?: unknown }) { return this.analysis.create(body) }
  @Get('analysis/jobs/:id') analysisJob(@Param('id') id: string) { return this.analysis.get(id) }
  @Get('health') health() { return { ok: true, demo: true, uiContract: 3 } }
  @Get('dashboard') dashboard(@Query() query: OrderFilters) { return this.service.dashboard(query) }
  @Get('orders') orders(@Query() query: OrderFilters) { return this.service.list(query) }
  @Get('orders/:id') detail(@Param('id') id: string) { return this.service.detail(id) }
  @Post('orders/:id/notes') note(@Param('id') id: string, @Body() body: { content?: unknown; requestId?: unknown }) { return this.service.addNote(id, body?.content, body?.requestId) }
  @Patch('orders/:id/review') review(@Param('id') id: string, @Body() body: { reviewed?: unknown }) { return this.service.review(id, body?.reviewed) }
  @Get('connections') connections() { return this.service.connections() }
  @Post('connections') saveConnection(@Body() body: IntegrationInput) { return this.service.saveConnection(body) }
  @Patch('connections/:id') updateConnection(@Param('id') id: string, @Body() body: IntegrationInput) { return this.service.saveConnection(body, id) }
  @Post('connections/:id/test') testConnection(@Param('id') id: string) { return this.service.testConnection(id) }
  @Patch('connections/:id/status') pauseConnection(@Param('id') id: string, @Body() body: { paused?: unknown }) { return this.service.pauseConnection(id, body?.paused) }
  @Get('products') products(@Query() query: OrderFilters) { return this.service.products(query) }
  @Post('reconcile') reconcile() { return this.service.refresh() }
}
@Catch(ServiceError)
class ServiceErrorFilter implements ExceptionFilter {
  catch(error: ServiceError, host: ArgumentsHost) { host.switchToHttp().getResponse().status(error.statusCode).json({ statusCode: error.statusCode, message: error.message }) }
}
@Module({ controllers: [OrdersController], providers: [{ provide: OrderService, useFactory: () => new OrderService() }, { provide: AnalysisService, inject: [OrderService], useFactory: (service: OrderService) => { const analysis = new AnalysisService(() => service.analysisSource()); analysis.start(); return analysis } }] })
class AppModule {}

const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] })
const port = Number(process.env.PORT ?? 3001)
const allowedOrigins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, 'http://127.0.0.1:5173', 'http://localhost:5173'])
app.use(['/api/connections', '/api/analysis'], (request: IncomingMessage, response: { status(code: number): { json(body: unknown): void } }, next: () => void) => {
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
    const origin = request.headers.origin
    if (origin && !allowedOrigins.has(origin)) return response.status(403).json({ message: 'Origem não permitida.' })
    const bodylessTest = request.method === 'POST' && /^\/[^/]+\/test(?:\?|$)/.test(request.url ?? '')
    if (!bodylessTest && !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) return response.status(415).json({ message: 'Envie os dados em formato JSON.' })
  }
  next()
})
app.enableShutdownHooks()
app.useGlobalFilters(new ServiceErrorFilter())
if (existsSync(resolve('dist'))) app.useStaticAssets(resolve('dist'))
await app.listen(port, '127.0.0.1')
console.log(`Orderly API: http://127.0.0.1:${port} — pedidos de exemplo e configuração de integrações`)
