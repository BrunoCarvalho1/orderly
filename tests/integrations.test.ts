import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { IntegrationService } from '../server/integrations.js'
import { ServiceError } from '../server/errors.js'
import type { IntegrationInput } from '../shared/integrations.js'

const fakeKey = 'API-test-only-not-a-real-credential-12345'
const input = (providerId = 'clickbank'): IntegrationInput => ({ providerId, name: 'Conta principal', settings: providerId === 'clickbank' ? { nickname: 'lojaprincipal' } : providerId === 'cartpanda' ? { shopSlug: 'loja-principal' } : {}, secrets: { apiKey: fakeKey }, frequencyMinutes: 60, historyDays: 7 })
function setup(fetcher: typeof fetch = async () => new Response('{"count":0}', { headers: { 'content-type': 'application/json' } })) {
  const directory = mkdtempSync(join(tmpdir(), 'orderly-integrations-')), file = join(directory, 'integrations.json')
  return { service: new IntegrationService(file, fetcher), file, directory, cleanup: () => { const absolute = resolve(directory), parent = resolve(tmpdir()); if (!absolute.startsWith(`${parent}\\`) && !absolute.startsWith(`${parent}/`)) throw new Error('Diretório temporário inesperado.'); rmSync(directory, { recursive: true, force: true }) } }
}
test('catálogo começa sem contas ou status fictícios de conexão', () => { const {service,cleanup}=setup();try{const data=service.overview();assert.equal(data.providers.length,7);assert.equal(data.accounts.length,0)}finally{cleanup()} })
test('configuração é persistida com chave criptografada e resposta sem segredo', () => {
  const {service,file,directory,cleanup}=setup()
  try{const account=service.save(input());assert.equal(account.status,'pending_validation');assert.equal(account.collectionEnabled,false);assert.equal(account.lastSyncAt,null);assert.deepEqual(account.configuredSecrets,['apiKey']);assert.ok(!JSON.stringify(account).includes(fakeKey));assert.ok(!readFileSync(file,'utf8').includes(fakeKey));assert.equal(readFileSync(join(directory,'integrations.key')).length,32);const restarted=new IntegrationService(file);assert.equal(restarted.overview().accounts[0]!.id,account.id)}finally{cleanup()}
})
test('ClickBank testa somente o endpoint oficial de leitura e não ativa coleta', async () => {
  let calls=0
  const {service,cleanup}=setup(async (url,options)=>{calls++;assert.match(String(url),/^https:\/\/api\.clickbank\.com\/rest\/1\.3\/orders2\/count\?/);assert.ok(!String(url).includes(fakeKey));assert.equal((options!.headers as Record<string,string>).Authorization,fakeKey);assert.equal(options!.method,'GET');assert.equal(options!.redirect,'error');return new Response('{"count":5}',{headers:{'content-type':'application/json'}})})
  try{const account=service.save(input());const result=await service.test(account.id);assert.equal(calls,1);assert.equal(result.status,'access_verified');assert.ok(result.lastVerifiedAt);assert.equal(result.collectionEnabled,false);assert.equal(result.lastSyncAt,null)}finally{cleanup()}
})
test('Digistore24 exige resposta positiva do provedor', async () => {
  const {service,cleanup}=setup(async(url,options)=>{assert.equal(String(url),'https://www.digistore24.com/api/call/getUserInfo');assert.equal((options!.headers as Record<string,string>)['X-DS-API-KEY'],fakeKey);return new Response('{"result":"success","data":{"id":123}}')})
  try{const a=service.save(input('digistore24'));assert.equal((await service.test(a.id)).status,'access_verified')}finally{cleanup()}
})
test('resposta JSON de erro com HTTP 200 não confirma acesso', async () => {
  for(const provider of ['clickbank','digistore24']){const {service,cleanup}=setup(async()=>new Response('{"result":"error","error":"invalid"}',{headers:{'content-type':'application/json'}}));try{const a=service.save(input(provider));assert.equal((await service.test(a.id)).status,'requires_attention')}finally{cleanup()}}
})
test('falha HTTP não expõe o corpo do provedor nem a chave salva', async () => {
  const {service,cleanup}=setup(async()=>new Response(fakeKey,{status:403}))
  try{const a=service.save(input());const result=await service.test(a.id);assert.equal(result.status,'requires_attention');assert.ok(!JSON.stringify(result).includes(fakeKey));assert.equal(result.lastVerifiedAt,null)}finally{cleanup()}
})
test('falha de rede mantém configuração e não apresenta sucesso', async () => {
  const {service,cleanup}=setup(async()=>{throw new TypeError('fetch failed')})
  try{const a=service.save(input());const result=await service.test(a.id);assert.equal(result.status,'requires_attention');assert.match(result.lastCheckMessage,/Não foi possível acessar/);assert.deepEqual(result.configuredSecrets,['apiKey'])}finally{cleanup()}
})
test('editar sem nova chave conserva a credencial e pede nova validação', async () => {
  const {service,cleanup}=setup(async(_url,options)=>{assert.equal((options!.headers as Record<string,string>).Authorization,fakeKey);return new Response('0')})
  try{const a=service.save(input());await service.test(a.id);const next=service.save({...input(),name:'Conta renomeada',secrets:{}},a.id);assert.equal(next.status,'pending_validation');assert.equal(next.lastVerifiedAt,null);assert.equal((await service.test(a.id)).status,'access_verified')}finally{cleanup()}
})
test('pausa bloqueia teste e retomada não inicia coleta', () => {
  const {service,cleanup}=setup();try{const a=service.save(input());assert.equal(service.pause(a.id,true).status,'paused');assert.throws(()=>service.test(a.id),ServiceError);const next=service.pause(a.id,false);assert.equal(next.status,'pending_validation');assert.equal(next.collectionEnabled,false)}finally{cleanup()}
})
test('configuração assistida permanece pendente sem tentar endpoints inventados', () => {
  let calls=0;const {service,cleanup}=setup(async()=>{calls++;throw new Error()})
  try{const a=service.save(input('cartpanda'));assert.throws(()=>service.test(a.id),(e:unknown)=>e instanceof ServiceError&&e.statusCode===422);assert.equal(service.overview().accounts[0]!.status,'pending_validation');assert.equal(calls,0)}finally{cleanup()}
})
test('BuyGoods salva caixa existente sem criar endereço ou conexão fictícia', () => {
  const {service,directory,cleanup}=setup();try{const a=service.save({providerId:'buygoods',name:'Oferta EUA',settings:{accountReference:'12345',reportEmail:'pedidos@example.com'},frequencyMinutes:60,historyDays:7});assert.equal(a.status,'pending_validation');assert.deepEqual(a.configuredSecrets,[]);assert.equal(existsSync(join(directory,'integrations.key')),false)}finally{cleanup()}
})
test('apelido diferente não duplica a mesma loja e URL com credenciais é rejeitada', () => {
  const {service,cleanup}=setup();try{service.save(input());assert.throws(()=>service.save({...input(),name:'Outro apelido'}),(e:unknown)=>e instanceof ServiceError&&e.statusCode===409);assert.throws(()=>service.save({providerId:'redrock',name:'Fornecedor',settings:{accountReference:'abc',portalUrl:'https://user:password@example.com'},frequencyMinutes:60,historyDays:7}),ServiceError)}finally{cleanup()}
})
test('histórico ilegível não é sobrescrito por nova configuração', () => {
  const {file,cleanup}=setup();try{writeFileSync(file,'conteúdo incompleto');const service=new IntegrationService(file);assert.ok(service.overview().warning);assert.throws(()=>service.save(input()),ServiceError);assert.equal(readFileSync(file,'utf8'),'conteúdo incompleto')}finally{cleanup()}
})
test('teste em andamento não sobrescreve pausa ou configuração posterior', async () => {
  let finish!: (r:Response)=>void
  const {service,cleanup}=setup(async()=>new Promise(resolve=>finish=resolve))
  try{const a=service.save(input());const first=service.test(a.id),second=service.test(a.id);assert.equal(first,second);service.pause(a.id,true);finish(new Response('0'));await assert.rejects(first,(e:unknown)=>e instanceof ServiceError&&e.statusCode===409);assert.equal(service.overview().accounts[0]!.status,'paused')}finally{cleanup()}
})


test('JVZoo persiste a conta pendente, evita duplicação e não consulta outro provedor', () => {
  let calls = 0
  const { service, file, cleanup } = setup(async () => { calls++; throw new Error('Não deve consultar a rede') })
  try {
    const values = { ...input('jvzoo'), settings: { accountReference: 'vendor-123' } }
    const account = service.save(values)
    assert.equal(account.providerId, 'jvzoo')
    assert.equal(account.status, 'pending_validation')
    assert.equal(account.collectionEnabled, false)
    assert.throws(() => service.test(account.id), (e: unknown) => e instanceof ServiceError && e.statusCode === 422)
    assert.equal(calls, 0)
    assert.throws(() => service.save({ ...values, name: 'Outra conta' }), (e: unknown) => e instanceof ServiceError && e.statusCode === 409)
    assert.equal(new IntegrationService(file).overview().accounts[0]!.providerId, 'jvzoo')
  } finally { cleanup() }
})
