<script setup lang="ts">
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { Sheet as DialogRoot, SheetContent as DialogContent, SheetTitle as DialogTitle, SheetDescription as DialogDescription, SheetClose as DialogClose } from '@/components/ui/sheet'
import { X, ArrowRight, Package, Check, Clock3, MessageSquare, Send, CheckCheck, Copy } from 'lucide-vue-next'
import type { OrderDetail, Note } from '../../shared/types'
import { api } from '@/lib/api'
import { readDraft, saveDraft } from '@/lib/drafts'
import { dateTime } from '@/lib/utils'
import Button from './ui/Button.vue'
import AsyncState from './AsyncState.vue'
import StatusBadge from './StatusBadge.vue'
import PlatformMark from './PlatformMark.vue'

const props = defineProps<{ orderId: string }>()
const emit = defineEmits<{ close: []; notify: [message: string, kind?: 'success' | 'error'] }>()
const query = useQuery({ queryKey: computed(() => ['order', props.orderId]), queryFn: ({ signal }) => api<OrderDetail>(`/orders/${encodeURIComponent(props.orderId)}`, { signal }) })
const data = query.data
const initial = readDraft(props.orderId)
const content = ref(initial.content)
const attempt = ref({ requestId: initial.requestId, submittedContent: initial.submittedContent })
const draftSaved = ref(false), copied = ref(false), copying = ref(false)
const noteError = ref(''), reviewError = ref('')
let alive = true, copiedTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => { alive = false; clearTimeout(copiedTimer) })
function preserveDraft() { draftSaved.value = saveDraft(props.orderId, { content: content.value, ...attempt.value }) }
watch(content, preserveDraft, { flush: 'sync' })
if (content.value) preserveDraft()
const client = useQueryClient()
type Submission = { id: string; content: string; requestId: string }
const addNote = useMutation({
  mutationFn: (input: Submission) => api<Note>(`/orders/${encodeURIComponent(input.id)}/notes`, { method: 'POST', body: JSON.stringify(input) }),
  onSuccess: async (_note, input) => {
    const current = readDraft(input.id)
    if (current.requestId === input.requestId && current.content.trim() === input.content) saveDraft(input.id, { content: '', requestId: '', submittedContent: '' })
    if (alive && content.value.trim() === input.content) { content.value = ''; attempt.value = { requestId: '', submittedContent: '' }; noteError.value = '' }
    await client.invalidateQueries({ queryKey: ['order', input.id] })
    emit('notify', 'Anotação salva no workspace local.')
  },
  onError: error => { noteError.value = error.message },
})
const review = useMutation({
  mutationFn: (input: { id: string; reviewed: boolean }) => api(`/orders/${encodeURIComponent(input.id)}/review`, { method: 'PATCH', body: JSON.stringify({ reviewed: input.reviewed }) }),
  onSuccess: async (_result, input) => { reviewError.value = ''; await Promise.all([client.invalidateQueries({ queryKey: ['order', input.id] }), client.invalidateQueries({ queryKey: ['orders'] }), client.invalidateQueries({ queryKey: ['dashboard'] })]); emit('notify', input.reviewed ? 'Revisão registrada. A situação logística continua em acompanhamento.' : 'Pedido devolvido à fila de revisão.') },
  onError: error => { reviewError.value = error.message },
})
const busy = computed(() => addNote.isPending.value || review.isPending.value)
function submitNote() {
  const text = content.value.trim()
  if (busy.value || !text || data.value?.workspaceWarning) return
  noteError.value = ''
  if (!attempt.value.requestId || attempt.value.submittedContent !== text) attempt.value = { requestId: crypto.randomUUID(), submittedContent: text }
  preserveDraft()
  addNote.mutate({ id: props.orderId, content: text, requestId: attempt.value.requestId })
}
function toggleReview() { if (busy.value || !data.value || data.value.workspaceWarning) return; reviewError.value = ''; review.mutate({ id: props.orderId, reviewed: !data.value.order.reviewed }) }
async function copy() {
  if (!data.value || copying.value) return
  copying.value = true
  try { await navigator.clipboard.writeText(data.value.order.externalId); copied.value = true; clearTimeout(copiedTimer); copiedTimer = setTimeout(() => copied.value = false, 2200) }
  catch { emit('notify', 'Não foi possível copiar. Você pode selecionar o identificador do pedido.', 'error') }
  finally { copying.value = false }
}
</script>
<template>
  <DialogRoot :open="true" @update:open="open => { if (!open) $emit('close') }"><DialogContent :show-close-button="false" class="order-drawer" aria-describedby="order-description"><header class="drawer-header"><div><p class="eyebrow">DETALHE DA CONCILIAÇÃO</p><DialogTitle class="drawer-title">{{ data?.order.externalId ?? 'Carregando pedido…' }}<TooltipProvider :delay-duration="350"><Tooltip v-if="data"><TooltipTrigger as-child><Button variant="ghost" size="icon" :aria-label="copied ? 'Identificador copiado' : 'Copiar identificador'" :title="copied ? 'Copiado!' : 'Copiar identificador'" :loading="copying" @click="copy"><Check v-if="copied" :size="15" /><Copy v-else-if="!copying" :size="15" /></Button></TooltipTrigger><TooltipContent>{{ copied ? 'Identificador copiado' : 'Copiar identificador' }}</TooltipContent></Tooltip></TooltipProvider></DialogTitle><DialogDescription id="order-description">Dados de demonstração · comparação entre venda e fornecedor</DialogDescription></div><DialogClose class="dialog-close" aria-label="Fechar detalhes do pedido"><X :size="20" /></DialogClose></header><div class="drawer-scroll"><AsyncState :loading="query.isPending.value" :error="query.error.value" :has-data="!!data" :refreshing="query.isFetching.value" @retry="query.refetch()"><template v-if="data"><div class="drawer-status-line"><StatusBadge :status="data.order.assessment.status" /><span v-if="data.order.reviewed" class="reviewed-label"><CheckCheck :size="13" />Revisado pela equipe</span></div><div :class="['assessment-box', `assessment-${data.order.assessment.severity}`]"><strong>O que encontramos</strong><p>{{ data.order.assessment.reason }}</p><div><ArrowRight :size="14" /><span>{{ data.order.assessment.nextAction }}</span></div></div><div class="source-comparison"><section><div class="source-heading"><PlatformMark :name="data.order.platform" small /><h3>Na plataforma de vendas</h3></div><dl><div><dt>Conta</dt><dd>{{ data.order.accountName }}</dd></div><div><dt>Pagamento</dt><dd>{{ data.order.payment === 'paid' ? 'Aprovado' : data.order.payment === 'refunded' ? 'Reembolsado' : 'Pendente' }}</dd></div><div><dt>Produto</dt><dd>{{ data.order.productName }}</dd></div><div><dt>SKU da oferta</dt><dd class="mono">{{ data.order.sku }}</dd></div><div><dt>Quantidade comercial</dt><dd>{{ data.order.quantity }} kit(s)</dd></div><div><dt>Unidades esperadas</dt><dd>{{ data.order.assessment.expectedUnits ?? 'Sem equivalência' }}</dd></div><div><dt>{{ data.order.payment === 'paid' ? 'Pago em' : 'Referência da transação' }}</dt><dd>{{ dateTime(data.order.paidAt) }}</dd></div></dl></section><section><div class="source-heading"><PlatformMark :name="data.order.supplier" small /><h3>No fornecedor</h3></div><dl><div><dt>Fornecedor</dt><dd>{{ data.order.supplier }}</dd></div><div><dt>Pedido no fornecedor</dt><dd class="mono">{{ data.order.assessment.fulfillmentIds.join(', ') || (data.order.assessment.status === 'unverified' ? 'Não verificado' : 'Não localizado') }}</dd></div><div><dt>SKU esperado</dt><dd class="mono">{{ data.mapping?.supplierSku ?? 'Sem vínculo' }}</dd></div><div><dt>Unidades registradas</dt><dd>{{ data.order.assessment.status === 'unverified' ? 'Dados sem confirmação atual' : data.order.assessment.receivedUnits }}</dd></div><div><dt>Despacho informado</dt><dd>{{ data.order.assessment.dispatchedUnits }} unidade(s)<span v-if="data.order.assessment.status === 'unverified'"> · dado anterior</span></dd></div><div><dt>Última coleta completa</dt><dd>{{ dateTime(data.sourceHealth.lastSuccessAt) }}</dd></div></dl></section></div><section class="drawer-section"><h3><Package :size="16" />Volumes e rastreios</h3><div v-if="!data.order.assessment.shipments.length" class="drawer-empty">{{ data.order.assessment.status === 'unverified' ? 'Aguardando uma coleta atualizada para conferir os volumes.' : 'Nenhum volume informado pelo fornecedor.' }}</div><div v-for="shipment in data.order.assessment.shipments" :key="shipment.id" class="shipment-card"><span class="shipment-icon"><Package :size="17" /></span><div><strong class="mono">{{ shipment.tracking || 'Sem rastreio' }}</strong><p>{{ shipment.carrier || 'Transportadora não informada' }} · {{ shipment.items.reduce((sum, item) => sum + item.quantity, 0) }} unidade(s)</p><small>{{ shipment.dispatchedAt ? `Despacho informado em ${dateTime(shipment.dispatchedAt)}` : 'Etiqueta criada; despacho ainda não confirmado' }}</small></div></div><p class="field-help">Rastreios fictícios. A demonstração não consulta transportadoras.</p></section><section class="drawer-section"><h3><Clock3 :size="16" />Marcos do pedido</h3><ol class="timeline"><li class="completed"><span /><strong>Pedido criado</strong><small>{{ dateTime(data.order.createdAt) }}</small></li><li :class="{ completed: data.order.payment === 'paid' }"><span /><strong>{{ data.order.payment === 'paid' ? 'Pagamento aprovado' : 'Pagamento fora da conciliação' }}</strong><small>{{ dateTime(data.order.paidAt) }}</small></li><li :class="{ completed: !!data.fulfillments.length && data.order.assessment.status !== 'unverified' }"><span /><strong>{{ data.order.assessment.status === 'unverified' ? 'Recebimento sem confirmação atual' : data.fulfillments.length ? 'Recebido pelo fornecedor' : 'Recebimento aguardando confirmação' }}</strong><small v-if="data.fulfillments[0]">{{ dateTime(data.fulfillments[0].receivedAt) }}{{ data.order.assessment.status === 'unverified' ? ' · registro anterior' : '' }}</small></li><li :class="{ completed: data.order.assessment.status === 'shipped' }"><span /><strong>{{ data.order.assessment.status === 'shipped' ? 'Despacho completo informado' : 'Despacho completo aguardando confirmação' }}</strong></li></ol></section><section class="drawer-section"><h3><MessageSquare :size="16" />Anotações da equipe<span class="count-pill">{{ data.notes.length }}</span></h3><p class="field-help">Salvas neste computador. Rascunhos são recuperados ao reabrir este pedido.</p><p v-if="data.workspaceWarning" class="inline-notice notice-error" role="alert">{{ data.workspaceWarning }}</p><div v-for="note in data.notes" :key="note.id" class="note"><div><strong>{{ note.author }}</strong><time>{{ dateTime(note.createdAt) }}</time></div><p>{{ note.content }}</p></div><form @submit.prevent="submitNote"><label class="sr-only" for="note-content">Adicionar anotação</label><Textarea id="note-content" v-model="content" :readonly="addNote.isPending.value" :aria-invalid="noteError.includes('caracteres')" :aria-describedby="noteError ? 'note-error' : 'note-draft-hint'" placeholder="Registre o que foi verificado ou a próxima ação…" maxlength="2000" rows="3" /><div class="note-actions"><small>{{ content.length }}/2000</small><span v-show="content" id="note-draft-hint" class="draft-hint">{{ draftSaved ? 'Rascunho preservado nesta sessão' : 'Rascunho mantido enquanto esta página estiver aberta' }}</span><Button variant="outline" size="sm" type="submit" :loading="addNote.isPending.value" :disabled="!content.trim() || busy || !!data.workspaceWarning"><Send v-if="!addNote.isPending.value" :size="13" />{{ addNote.isPending.value ? 'Salvando…' : 'Salvar anotação' }}</Button></div></form><p v-if="noteError" id="note-error" class="form-error" role="alert">{{ noteError }} Seu rascunho foi mantido.</p></section></template></AsyncState></div><footer v-if="data" class="drawer-footer"><span :class="{ 'form-error': reviewError }" :role="reviewError ? 'alert' : undefined">{{ reviewError || 'Revisar não resolve a divergência logística.' }}</span><Button :variant="data.order.reviewed ? 'outline' : 'primary'" :loading="review.isPending.value" :disabled="busy || !!data.workspaceWarning" @click="toggleReview"><CheckCheck v-if="!review.isPending.value" :size="15" />{{ review.isPending.value ? 'Registrando…' : data.order.reviewed ? 'Desmarcar revisão' : 'Marcar como revisado' }}</Button></footer></DialogContent></DialogRoot>
</template>
