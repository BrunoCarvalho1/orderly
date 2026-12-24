<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Sparkles, Plus, ArrowUpRight, ArrowUp, SlidersHorizontal, Database, CalendarDays, MessageSquare, RefreshCw, ShieldCheck, Info, ChevronDown } from 'lucide-vue-next'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import Button from '@/components/ui/Button.vue'
import { api, queryString } from '@/lib/api'
import { number, dateTime } from '@/lib/utils'
import { analysisState as state, newChat, type ChatExchange } from '@/lib/analysis'
import type { AnalysisScope, AnalysisOverview, AnalysisJob } from '../../shared/analysis'
import './analysis.css'

const query = useQuery({ queryKey: computed(() => ['analysis', { ...state.scope }]), queryFn: ({ signal }) => api<AnalysisOverview>(`/analysis?${queryString(state.scope as unknown as Record<string, unknown>)}`, { signal }), refetchInterval: 60_000, refetchOnWindowFocus: true })
const snapshot = computed(() => query.data.value?.snapshot)
const connected = computed(() => !!query.data.value?.provider.connected)
const conversation = computed(() => state.conversations.find(item => item.id === state.activeConversationId)!)
const busy = computed(() => conversation.value.exchanges.some(item => item.status === 'submitting' || item.status === 'running'))
const pending = computed(() => state.conversations.flatMap(item => item.exchanges).filter(item => item.status === 'running' && item.jobId))
const polling = useQuery({
  queryKey: computed(() => ['analysis-chat-jobs', pending.value.map(item => item.jobId)]), enabled: computed(() => pending.value.length > 0),
  queryFn: ({ signal }) => Promise.all(pending.value.map(async exchange => {
    try { return { id: exchange.id, job: await api<AnalysisJob>(`/analysis/jobs/${encodeURIComponent(exchange.jobId!)}`, { signal }), error: '' } }
    catch (error) { if (signal.aborted) throw error; return { id: exchange.id, job: undefined, error: (error as Error).message } }
  })), refetchInterval: 1000, retry: false,
})
function accept(exchange: ChatExchange, job: AnalysisJob) {
  exchange.jobId = job.id; exchange.period = job.snapshot.period.label
  exchange.status = job.status; exchange.text = job.text; exchange.error = job.error
}
watch(polling.data, results => {
  for (const result of results ?? []) {
    const exchange = state.conversations.flatMap(item => item.exchanges).find(item => item.id === result.id)
    if (!exchange || exchange.status !== 'running') continue
    if (result.job) accept(exchange, result.job)
    else { exchange.status = 'failed'; exchange.error = result.error }
  }
})
const transcript = ref<HTMLElement | null>(null), pinned = ref(true)
function scrollLatest() { pinned.value = true; nextTick(() => { if (transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight }) }
watch(() => conversation.value.exchanges.map(item => `${item.id}:${item.status}:${item.text ?? ''}`).join('|'), () => { if (pinned.value) scrollLatest() })
watch(() => state.activeConversationId, scrollLatest)
function trackScroll() { const el = transcript.value; if (el) pinned.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }
function startConversation() {
  if (!conversation.value.exchanges.length && !conversation.value.draft.trim()) { document.getElementById('analysis-question')?.focus(); return }
  if (state.conversations.length >= 20) return
  const chat = newChat(); state.conversations.unshift(chat); state.activeConversationId = chat.id
  nextTick(() => document.getElementById('analysis-question')?.focus())
}
async function submit(exchange?: ChatExchange) {
  const chat = conversation.value
  const question = exchange?.question ?? chat.draft.trim()
  if (!connected.value || !snapshot.value || !question || busy.value) return
  if (!exchange) {
    chat.exchanges.push({ id: crypto.randomUUID(), question, createdAt: new Date().toISOString(), scope: { ...state.scope }, period: snapshot.value.period.label, status: 'submitting' })
    exchange = chat.exchanges[chat.exchanges.length - 1]
    chat.draft = ''; if (chat.exchanges.length === 1) chat.title = question.slice(0, 55)
  }
  exchange.status = 'submitting'; exchange.error = undefined
  scrollLatest()
  try { accept(exchange, await api<AnalysisJob>('/analysis/jobs', { method: 'POST', body: JSON.stringify({ scope: exchange.scope, question: exchange.question, conversationId: chat.id }) })) }
  catch (error) { exchange.status = 'failed'; exchange.error = (error as Error).message }
}
function keyboard(event: KeyboardEvent) { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && connected.value) { event.preventDefault(); void submit() } }
const suggestions = [
  { title: 'Pedidos que precisam de atenção', text: 'Quais pedidos precisam de mais atenção neste período?' },
  { title: 'Envios e rastreamentos', text: 'O que está impedindo a confirmação dos envios?' },
  { title: 'Análise por produto', text: 'Quais produtos concentram as exceções e o que vale investigar?' },
]
function suggest(text: string) { conversation.value.draft = text; nextTick(() => document.getElementById('analysis-question')?.focus()) }
const contextOpen = ref(false), dataOpen = ref(false), setupOpen = ref(false), filterError = ref('')
const draft = reactive({ ...state.scope, from: state.scope.from ?? '', to: state.scope.to ?? '' })
function openContext() { Object.assign(draft, { ...state.scope, from: state.scope.from ?? '', to: state.scope.to ?? '' }); filterError.value = ''; contextOpen.value = true }
function apply() {
  if (draft.range === 'custom' && (!draft.from || !draft.to || draft.from > draft.to || Date.parse(draft.to) - Date.parse(draft.from) >= 366 * 86_400_000)) { filterError.value = 'Escolha datas válidas, em um período de até 366 dias.'; return }
  state.scope = { range: draft.range, platform: draft.platform, supplier: draft.supplier, ...(draft.range === 'custom' ? { from: draft.from, to: draft.to } : {}) } as AnalysisScope
  contextOpen.value = false
}
</script>

<template>
  <Card class="order-chat">
    <header class="chat-header"><div class="chat-heading"><span class="chat-avatar"><Sparkles :size="19" /></span><div><h2>Assistente de pedidos</h2><p>{{ connected ? query.data.value?.provider.name : 'Seu espaço para conversar sobre a operação' }}</p></div></div><div class="chat-header-actions"><Badge variant="outline" :class="{ 'chat-connected': connected }">{{ connected ? 'IA conectada' : 'Conexão pendente' }}</Badge><Button variant="ghost" size="sm" :disabled="state.conversations.length >= 20" @click="startConversation"><Plus :size="16" />Nova conversa</Button></div></header>
    <div class="chat-context-bar"><div class="chat-scope-label"><CalendarDays :size="14" /><span class="analysis-active-scope">{{ snapshot?.period.label ?? 'Carregando período' }}<template v-if="state.scope.platform !== 'all'"> · {{ state.scope.platform }}</template><template v-if="state.scope.supplier !== 'all'"> · {{ state.scope.supplier }}</template></span></div><div><Button variant="ghost" size="sm" aria-label="Alterar contexto" title="Alterar contexto" @click="openContext"><SlidersHorizontal :size="14" /><span class="chat-context-full">Alterar contexto</span><span class="chat-context-short" aria-hidden="true">Contexto</span></Button><Button variant="ghost" size="sm" aria-label="Dados do período" title="Dados do período" @click="dataOpen = true"><Database :size="14" /><span class="chat-context-full">Dados do período</span><span class="chat-context-short" aria-hidden="true">Dados</span></Button></div></div>
    <div v-if="state.conversations.length > 1" class="chat-conversations"><Label for="chat-conversation">Conversa</Label><select id="chat-conversation" v-model="state.activeConversationId"><option v-for="chat in state.conversations" :key="chat.id" :value="chat.id">{{ chat.title }}</option></select><small>Histórico desta sessão</small></div>

    <div ref="transcript" class="chat-transcript" role="log" aria-label="Mensagens da conversa" aria-live="polite" aria-relevant="additions text" @scroll="trackScroll">
      <div v-if="!conversation.exchanges.length" class="chat-welcome"><span class="chat-welcome-symbol"><Sparkles :size="27" :stroke-width="1.5" /></span><h3>O que você quer saber<br />sobre os seus pedidos?</h3><p>Pergunte sobre envios, produtos e exceções.</p><div class="chat-starters"><button v-for="suggestion in suggestions" :key="suggestion.title" type="button" @click="suggest(suggestion.text)"><MessageSquare :size="16" /><span>{{ suggestion.title }}</span><ArrowUpRight :size="14" /></button></div></div>
      <template v-for="exchange in conversation.exchanges" :key="exchange.id">
        <article class="chat-message chat-message-user"><div class="chat-message-meta"><strong>Você</strong><span>{{ exchange.period }} · {{ exchange.scope.platform === 'all' ? 'Todas as plataformas' : exchange.scope.platform }} · {{ exchange.scope.supplier === 'all' ? 'Todos os fornecedores' : exchange.scope.supplier }}</span></div><p>{{ exchange.question }}</p></article>
        <article class="chat-message chat-message-assistant"><div class="chat-message-meta"><span class="chat-small-avatar"><Sparkles :size="14" /></span><strong>Assistente de pedidos</strong></div><div v-if="exchange.status === 'submitting' || exchange.status === 'running'" class="chat-thinking" role="status"><RefreshCw :size="15" class="spinning" /><span>Analisando os pedidos deste contexto…</span></div><div v-else-if="exchange.status === 'failed'" class="chat-message-error"><p role="alert">{{ exchange.error }}</p><Button variant="outline" size="sm" :disabled="busy || !connected" @click="submit(exchange)">Tentar novamente</Button></div><template v-else><div class="chat-answer">{{ exchange.text }}</div><small>{{ exchange.period }} · Confira as evidências antes de agir.</small></template></article>
      </template>
    </div>
    <button v-if="!pinned && conversation.exchanges.length" class="chat-latest" type="button" @click="scrollLatest"><ChevronDown :size="14" />Ver últimas mensagens</button>

    <div class="chat-composer-area"><div v-if="!connected" class="chat-connection-note"><Info :size="15" /><span class="chat-connection-full">A IA será conectada depois. Você já pode preparar sua pergunta.</span><span class="chat-connection-short">IA não conectada.</span><button type="button" @click="setupOpen = true">Sobre a conexão</button></div><div v-if="query.error.value" class="chat-load-error" role="alert">{{ query.error.value.message }} <button type="button" @click="query.refetch()">Tentar novamente</button></div><form class="chat-composer" @submit.prevent="submit()"><Label for="analysis-question" class="sr-only">Mensagem para a IA</Label><Textarea id="analysis-question" v-model="conversation.draft" rows="2" maxlength="1200" placeholder="Pergunte sobre os seus pedidos…" aria-describedby="chat-composer-hint" @keydown="keyboard" /><div class="chat-composer-bottom"><span><ShieldCheck :size="13" />Somente análise de pedidos</span><span class="chat-character-count">{{ conversation.draft.length }}/1200</span><Button type="submit" size="icon" :disabled="!connected || !snapshot || !conversation.draft.trim() || busy" :loading="busy" aria-label="Enviar mensagem"><ArrowUp v-if="!busy" :size="19" /></Button></div></form><p id="chat-composer-hint" class="chat-composer-hint">{{ connected ? 'Enter para enviar · Shift + Enter para uma nova linha. A IA pode cometer erros.' : 'Conecte um provedor de IA para enviar mensagens.' }}</p></div>
  </Card>
  <p class="chat-session-note"><ShieldCheck :size="13" />O chat não altera pedidos ou integrações. As conversas ficam nesta sessão e são apagadas ao recarregar a página.</p>

  <Dialog v-model:open="contextOpen"><DialogContent class="chat-context-dialog"><DialogTitle>Contexto da conversa</DialogTitle><DialogDescription>Defina os dados que serão usados nas próximas mensagens. Respostas anteriores mantêm o contexto original.</DialogDescription><form class="chat-context-form" @submit.prevent="apply"><div><Label for="analysis-range">Período</Label><select id="analysis-range" v-model="draft.range"><option value="24h">Últimas 24 horas</option><option value="7d">Últimos 7 dias</option><option value="30d">Últimos 30 dias</option><option value="custom">Escolher datas</option></select></div><div v-if="draft.range === 'custom'" class="chat-date-fields"><div><Label for="analysis-from">Data inicial</Label><Input id="analysis-from" v-model="draft.from" type="date" required :max="draft.to || undefined" /></div><div><Label for="analysis-to">Data final</Label><Input id="analysis-to" v-model="draft.to" type="date" required :min="draft.from || undefined" /></div></div><div><Label for="analysis-platform">Plataforma</Label><select id="analysis-platform" v-model="draft.platform"><option value="all">Todas as plataformas</option><option>Cartpanda</option><option>BuyGoods</option><option>ClickBank</option><option>Digistore24</option><option>JVZoo</option></select></div><div><Label for="analysis-supplier">Fornecedor</Label><select id="analysis-supplier" v-model="draft.supplier"><option value="all">Todos os fornecedores</option><option>ShipOffers</option><option>RedRock</option></select></div><p v-if="filterError" class="form-error" role="alert">{{ filterError }}</p><small>Data de criação do pedido · Horário de Brasília</small><Button type="submit">Aplicar contexto</Button></form></DialogContent></Dialog>
  <Sheet v-model:open="dataOpen"><SheetContent class="chat-data-sheet"><SheetTitle>Dados do período</SheetTitle><SheetDescription>Indicadores calculados por regras, disponíveis como contexto da conversa.</SheetDescription><template v-if="snapshot"><p class="chat-data-period">{{ snapshot.period.label }}</p><dl class="chat-data-metrics"><div><dt>Pedidos no período</dt><dd>{{ number(snapshot.totals.orders) }}</dd></div><div><dt>Precisam de atenção</dt><dd>{{ number(snapshot.totals.issues) }}</dd></div><div><dt>Despacho informado</dt><dd>{{ number(snapshot.totals.shipped) }}</dd></div><div><dt>Verificação pendente</dt><dd>{{ number(snapshot.totals.unverified) }}</dd></div></dl><div class="chat-data-insights"><article v-for="insight in snapshot.insights" :key="insight.id"><h3>{{ insight.title }}</h3><p>{{ insight.description }}</p></article></div><details><summary>Base e limites dos dados</summary><ul><li v-for="limitation in snapshot.limitations" :key="limitation">{{ limitation }}</li></ul></details><small>Avaliado em {{ dateTime(snapshot.evaluatedAt) }}. Monitoramento local a cada minuto enquanto o servidor está ligado.</small></template><p v-else>{{ query.error.value?.message ?? 'Carregando os dados do período…' }}</p><Button variant="outline" :loading="query.isFetching.value" @click="query.refetch()">Atualizar dados</Button></SheetContent></Sheet>
  <Dialog v-model:open="setupOpen"><DialogContent><DialogTitle>Conectar a IA ao chat</DialogTitle><DialogDescription>A conexão ainda não está disponível na interface. Esta etapa ficou para depois, conforme combinado.</DialogDescription><p class="chat-setup-text">O fluxo de conexão ainda precisa ser implementado: escolher o provedor, cadastrar a chave de API com segurança no servidor, testar o acesso e habilitar o chat. Depois disso, você poderá enviar perguntas e continuar a conversa.</p><Button @click="setupOpen = false">Entendi</Button></DialogContent></Dialog>
</template>
