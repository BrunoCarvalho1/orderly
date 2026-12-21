import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { integrationProviders, providerById } from '../shared/integrations.js'
import type { IntegrationAccount, IntegrationInput, IntegrationOverview, IntegrationProvider } from '../shared/integrations.js'
import { ServiceError } from './errors.js'

type Sealed = { iv: string; tag: string; data: string }
type StoredAccount = Omit<IntegrationAccount, 'configuredSecrets'> & { secretKeys: string[]; sealed?: Sealed }
export class IntegrationService {
  private accounts: StoredAccount[] = []
  private file: string
  private keyFile: string
  private warning?: string
  private fetcher: typeof fetch
  private inFlight = new Map<string, Promise<IntegrationAccount>>()
  constructor(file = resolve('.local/integrations.json'), fetcher: typeof fetch = fetch) {
    this.file = file; this.keyFile = join(dirname(file), 'integrations.key'); this.fetcher = fetcher
    if (existsSync(file)) {
      try {
        const data = JSON.parse(readFileSync(file, 'utf8'))
        if (data.version !== 1 || !Array.isArray(data.accounts) || !data.accounts.every((a: StoredAccount) => {
          const p = a && providerById(a.providerId)
          return p && typeof a.id === 'string' && typeof a.name === 'string' && a.name.length >= 2 && a.name.length <= 80 && ['pending_validation','access_verified','requires_attention','paused'].includes(a.status) && Array.isArray(a.secretKeys) && a.secretKeys.every(k => p.fields.some(f => f.key === k && f.type === 'password')) && (!a.secretKeys.length || a.sealed && typeof a.sealed.iv === 'string' && typeof a.sealed.tag === 'string' && typeof a.sealed.data === 'string') && a.settings && !Array.isArray(a.settings) && typeof a.settings === 'object' && Object.entries(a.settings).every(([k,v]) => typeof v === 'string' && p.fields.some(f => f.key === k && f.type !== 'password')) && p.fields.filter(f => f.required && f.type !== 'password').every(f => !!a.settings[f.key]?.trim()) && [15,30,60,360,1440].includes(a.frequencyMinutes) && [7,30,90].includes(a.historyDays) && Number.isInteger(a.revision) && a.revision > 0
        })) throw new Error()
        this.accounts = data.accounts
      } catch { this.warning = 'As configurações salvas não puderam ser lidas. Novas gravações estão bloqueadas para preservar os dados existentes.' }
    }
  }
  private key(create = false): Buffer {
    try {
      if (!existsSync(this.keyFile)) {
        if (!create) throw new Error()
        mkdirSync(dirname(this.keyFile), { recursive: true })
        writeFileSync(this.keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 })
      }
      const key = readFileSync(this.keyFile)
      if (key.length !== 32) throw new Error()
      return key
    } catch { throw new ServiceError(503, 'O armazenamento das credenciais não está disponível. Nenhum acesso foi confirmado.') }
  }
  private encrypt(id: string, providerId: string, values: Record<string, string>): Sealed {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', this.key(true), iv)
    cipher.setAAD(Buffer.from(`${id}:${providerId}`))
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(values), 'utf8'), cipher.final()])
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: encrypted.toString('base64') }
  }
  private decrypt(account: StoredAccount): Record<string, string> {
    if (!account.sealed) return {}
    try {
      const cipher = createDecipheriv('aes-256-gcm', this.key(), Buffer.from(account.sealed.iv, 'base64'))
      cipher.setAAD(Buffer.from(`${account.id}:${account.providerId}`)); cipher.setAuthTag(Buffer.from(account.sealed.tag, 'base64'))
      return JSON.parse(Buffer.concat([cipher.update(Buffer.from(account.sealed.data, 'base64')), cipher.final()]).toString('utf8'))
    } catch { throw new ServiceError(503, 'As credenciais não puderam ser lidas. Verifique o armazenamento local antes de testar o acesso.') }
  }
  private public(account: StoredAccount): IntegrationAccount {
    return { id: account.id, providerId: account.providerId, name: account.name, status: account.status, settings: { ...account.settings }, configuredSecrets: [...account.secretKeys], frequencyMinutes: account.frequencyMinutes, historyDays: account.historyDays, createdAt: account.createdAt, updatedAt: account.updatedAt, lastCheckAt: account.lastCheckAt, lastVerifiedAt: account.lastVerifiedAt, lastCheckMessage: account.lastCheckMessage, lastSyncAt: null, collectionEnabled: false, revision: account.revision }
  }
  private find(id: string) { const account = this.accounts.find(a => a.id === id); if (!account) throw new ServiceError(404, 'Conta de integração não encontrada.'); return account }
  private persist(next: StoredAccount[]) {
    if (this.warning) throw new ServiceError(503, this.warning)
    try { mkdirSync(dirname(this.file), { recursive: true }); writeFileSync(`${this.file}.tmp`, JSON.stringify({ version: 1, accounts: next }, null, 2), { mode: 0o600 }); renameSync(`${this.file}.tmp`, this.file); this.accounts = next }
    catch { throw new ServiceError(503, 'Não foi possível salvar a integração. A alteração não foi confirmada.') }
  }
  overview(): IntegrationOverview { return { providers: integrationProviders, accounts: this.accounts.map(a => this.public(a)), warning: this.warning } }
  save(input: IntegrationInput, id?: string): IntegrationAccount {
    if (this.warning) throw new ServiceError(503, this.warning)
    const provider = providerById(input?.providerId)
    if (!provider) throw new ServiceError(400, 'Selecione uma plataforma válida.')
    const existing = id ? this.find(id) : undefined
    if (existing && existing.providerId !== provider.id) throw new ServiceError(400, 'A plataforma de uma conta existente não pode ser alterada.')
    const name = typeof input.name === 'string' ? input.name.trim() : ''
    if (name.length < 2 || name.length > 80) throw new ServiceError(400, 'Informe um nome para a conta, entre 2 e 80 caracteres.')
    if (this.accounts.some(a => a.id !== id && a.providerId === provider.id && a.name.toLocaleLowerCase() === name.toLocaleLowerCase())) throw new ServiceError(409, 'Já existe uma conta com esse nome nesta plataforma.')
    if (![15, 30, 60, 360, 1440].includes(input.frequencyMinutes) || ![7, 30, 90].includes(input.historyDays)) throw new ServiceError(400, 'Selecione uma frequência e um período de histórico válidos.')
    if (!input.settings || typeof input.settings !== 'object' || Array.isArray(input.settings) || input.secrets && (typeof input.secrets !== 'object' || Array.isArray(input.secrets))) throw new ServiceError(400, 'Os dados de configuração são inválidos.')
    const settings: Record<string, string> = {}, secrets = existing ? this.decrypt(existing) : {}
    for (const field of provider.fields) {
      const source = field.type === 'password' ? input.secrets?.[field.key] : input.settings[field.key]
      if (source !== undefined && typeof source !== 'string') throw new ServiceError(400, `O campo ${field.label} é inválido.`)
      const value = typeof source === 'string' ? source.trim() : ''
      if (field.type === 'password') {
        if (value && (value.length < 8 || value.length > 4096 || /[\r\n]/.test(value))) throw new ServiceError(400, `Verifique o campo ${field.label}.`)
        if (value) secrets[field.key] = value
        if (field.required && !secrets[field.key]) throw new ServiceError(400, `Preencha o campo ${field.label}.`)
      } else {
        if (field.required && !value || value.length > 250) throw new ServiceError(400, `Verifique o campo ${field.label}.`)
        if (field.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new ServiceError(400, 'Informe um e-mail válido para receber os relatórios.')
        if (field.type === 'url' && value) { try { const u = new URL(value); if (u.protocol !== 'https:' || u.username || u.password) throw new Error() } catch { throw new ServiceError(400, 'Informe um endereço HTTPS válido, sem credenciais na URL.') } }
        settings[field.key] = value
      }
    }
    if (provider.id === 'cartpanda' && !/^[a-z0-9][a-z0-9-]{1,62}$/.test(settings.shopSlug ?? '')) throw new ServiceError(400, 'Informe apenas o slug da loja Cartpanda, sem domínio ou barras.')
    if (provider.id === 'clickbank' && !/^[a-zA-Z0-9_-]{2,64}$/.test(settings.nickname ?? '')) throw new ServiceError(400, 'Confira o nickname da conta ClickBank.')
    const identity = (p: string, fields: Record<string, string>, credentials: Record<string, string>) => p === 'digistore24' ? createHash('sha256').update(credentials.apiKey ?? '').digest('hex') : p === 'cartpanda' ? fields.shopSlug.toLowerCase() : p === 'clickbank' ? fields.nickname.toLowerCase() : `${fields.accountReference?.toLowerCase()}:${p === 'redrock' ? fields.portalUrl?.replace(/\/$/, '').toLowerCase() : ''}`
    const candidate = identity(provider.id, settings, secrets)
    if (this.accounts.some(a => a.id !== id && a.providerId === provider.id && identity(a.providerId, a.settings, provider.id === 'digistore24' ? this.decrypt(a) : {}) === candidate)) throw new ServiceError(409, 'Esta conta já está cadastrada. Edite a configuração existente para atualizar o acesso.')
    const now = new Date().toISOString(), accountId = existing?.id ?? randomUUID(), keys = Object.keys(secrets)
    const account: StoredAccount = { id: accountId, providerId: provider.id, name, settings, secretKeys: keys, ...(keys.length ? { sealed: this.encrypt(accountId, provider.id, secrets) } : {}), status: existing?.status === 'paused' ? 'paused' : 'pending_validation', frequencyMinutes: input.frequencyMinutes, historyDays: input.historyDays, createdAt: existing?.createdAt ?? now, updatedAt: now, lastCheckAt: existing?.lastCheckAt ?? null, lastVerifiedAt: null, lastCheckMessage: existing ? 'Configuração atualizada. Valide o acesso novamente.' : 'Configuração salva. O acesso ainda não foi validado.', lastSyncAt: null, collectionEnabled: false, revision: (existing?.revision ?? 0) + 1 }
    this.persist(existing ? this.accounts.map(a => a.id === accountId ? account : a) : [...this.accounts, account])
    return this.public(account)
  }
  pause(id: string, paused: unknown) {
    if (typeof paused !== 'boolean') throw new ServiceError(400, 'Informe um estado de pausa válido.')
    const existing = this.find(id), now = new Date().toISOString()
    const next: StoredAccount = { ...existing, status: paused ? 'paused' : 'pending_validation', lastCheckMessage: paused ? 'Conta pausada. Nenhuma coleta será iniciada.' : 'Conta retomada. Valide o acesso antes de habilitar a coleta.', updatedAt: now, revision: existing.revision + 1 }
    this.persist(this.accounts.map(a => a.id === id ? next : a)); return this.public(next)
  }
  test(id: string): Promise<IntegrationAccount> {
    const existing = this.find(id), provider = providerById(existing.providerId)!
    if (existing.status === 'paused') throw new ServiceError(409, 'Retome a conta antes de testar o acesso.')
    if (!provider.testAvailable) throw new ServiceError(422, 'Esta plataforma precisa de validação assistida. A configuração permanece salva e pendente.')
    const pending = this.inFlight.get(id)
    if (pending) return pending
    const request = this.check(existing, provider).finally(() => this.inFlight.delete(id))
    this.inFlight.set(id, request); return request
  }
  private async check(snapshot: StoredAccount, provider: IntegrationProvider): Promise<IntegrationAccount> {
    const secrets = this.decrypt(snapshot)
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 8000)
    let valid = false, message = ''
    try {
      const url = provider.id === 'digistore24' ? 'https://www.digistore24.com/api/call/getUserInfo' : `https://api.clickbank.com/rest/1.3/orders2/count?role=VENDOR&vendor=${encodeURIComponent(snapshot.settings.nickname!)}`
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (provider.id === 'digistore24') headers['X-DS-API-KEY'] = secrets.apiKey!
      else headers.Authorization = secrets.apiKey!
      const response = await this.fetcher(url, { method: 'GET', headers, signal: controller.signal, redirect: 'error' })
      if (response.status === 401 || response.status === 403) message = 'O provedor recusou o acesso. Confira a chave, a conta e as permissões de leitura; limites de uso também podem impedir a consulta.'
      else if (response.status === 429) message = 'O limite de consultas foi atingido. Aguarde antes de testar novamente.'
      else if (!response.ok) message = 'O provedor não concluiu a validação. Tente novamente mais tarde.'
      else {
        const reader = response.body?.getReader(); let body = '', size = 0
        if (reader) { const decoder = new TextDecoder(); while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 65_536) { await reader.cancel(); throw new Error() } body += decoder.decode(chunk.value, { stream: true }) } body += decoder.decode() }
        if (provider.id === 'digistore24') { const data = JSON.parse(body); valid = data?.result === 'success' && !!data.data && typeof data.data === 'object' && !Array.isArray(data.data) }
        else {
          let countConfirmed = /^\s*\d+\s*$/.test(body) || /<count(?:\s[^>]*)?>\s*\d+\s*<\/count>/i.test(body)
          if (response.headers.get('content-type')?.includes('json')) {
            const data = JSON.parse(body)
            countConfirmed = typeof data === 'number' ? Number.isFinite(data) && data >= 0 : !!data && typeof data === 'object' && !data.error && data.result !== 'error' && data.success !== false && Object.entries(data).some(([key, value]) => /count/i.test(key) && (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value)) && Number(value) >= 0)
          }
          valid = response.status === 200 && countConfirmed && !/<(?:!doctype|html|script)\b/i.test(body)
        }
        message = valid ? 'O provedor aceitou o acesso de leitura. A coleta de pedidos ainda precisa ser habilitada.' : 'A resposta recebida não confirmou o acesso. Verifique a configuração antes de prosseguir.'
      }
    } catch { message = controller.signal.aborted ? 'O provedor não respondeu no prazo. A configuração foi mantida; tente novamente.' : 'Não foi possível acessar o provedor. A configuração foi mantida; verifique a conexão e tente novamente.' }
    finally { clearTimeout(timeout) }
    const current = this.find(snapshot.id)
    if (current.revision !== snapshot.revision || current.status === 'paused') throw new ServiceError(409, 'A configuração mudou durante o teste. Execute uma nova validação.')
    const now = new Date().toISOString(), next: StoredAccount = { ...current, status: valid ? 'access_verified' : 'requires_attention', lastCheckAt: now, lastVerifiedAt: valid ? now : current.lastVerifiedAt, lastCheckMessage: message, updatedAt: now }
    this.persist(this.accounts.map(a => a.id === next.id ? next : a)); return this.public(next)
  }
}
