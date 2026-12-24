<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { ChevronDown, ChevronRight, RefreshCw, ArrowUpRight, HelpCircle, X, Menu, FlaskConical, Check, CircleAlert } from 'lucide-vue-next'
import Button from './components/ui/Button.vue'
import AccountPanel from './components/AccountPanel.vue'
import ProfileMenu from './components/ProfileMenu.vue'
import SidebarContent from './components/SidebarContent.vue'
import PageLoading from './components/PageLoading.vue'
import PageLoadError from './components/PageLoadError.vue'
import OrderDrawer from './components/OrderDrawer.vue'
import { api } from './lib/api'
import { defaults, normalizeFilters, readRoute, routeUrl, viewLabels } from '../shared/ux'
import type { OrderFilters } from '../shared/types'

const lazy = (loader: () => Promise<any>) => defineAsyncComponent({ loader, loadingComponent: PageLoading, errorComponent: PageLoadError, delay: 120, timeout: 15_000 })
const Overview = lazy(() => import('./views/Overview.vue'))
const Orders = lazy(() => import('./views/Orders.vue'))
const Connections = lazy(() => import('./views/Connections.vue'))
const Products = lazy(() => import('./views/Products.vue'))
const Analysis = lazy(() => import('./views/Analysis.vue'))
type View = 'overview' | 'orders' | 'connections' | 'products' | 'analysis'
const view = ref<View>('overview')
const filters = reactive(normalizeFilters())
const selectedId = ref<string | null>(null)
const mobileNav = ref(false)
const help = ref(false)
const accountOpen = ref(false)
let accountNavigation = false
const accountSection = ref<'account' | 'settings' | 'logout'>('account')
async function openAccount(section: 'account' | 'settings' | 'logout') {
  accountNavigation = false
  mobileNav.value = false
  accountSection.value = section
  await nextTick()
  accountOpen.value = true
}
function accountConnections() { accountNavigation = true; accountOpen.value = false; navigate('connections') }
function focusAccountTrigger(event: Event) {
  event.preventDefault()
  nextTick(() => {
    if (accountNavigation) { accountNavigation = false; heading.value?.focus({ preventScroll: true }); return }
    const sidebarTrigger = document.querySelector<HTMLButtonElement>('.sidebar-desktop .profile-trigger')
    const trigger = sidebarTrigger?.offsetParent ? sidebarTrigger : document.querySelector<HTMLButtonElement>('.topbar .profile-trigger')
    trigger?.focus({ preventScroll: true })
  })
}
const heading = ref<HTMLHeadingElement | null>(null)
const toast = ref<{ message: string; kind: 'success' | 'error' } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
let closingOrder = false
let desktopMedia: MediaQueryList | undefined
let returnFocusToPage = false
const client = useQueryClient()
const activeTitle = computed(() => viewLabels[view.value])

function restore() {
  const route = readRoute(location.search)
  closingOrder = false
  view.value = route.view; Object.assign(filters, route.filters); selectedId.value = route.orderId; mobileNav.value = false
}
restore()
function replaceUrl() { history.replaceState(history.state, '', routeUrl(view.value, filters, selectedId.value)) }
watch([view, () => ({ ...filters }), selectedId], replaceUrl, { deep: true })
watch(view, async () => { document.title = `${activeTitle.value} · Orderly`; await nextTick(); heading.value?.focus({ preventScroll: true }) })
function shortcuts(event: KeyboardEvent) {
  const element = document.activeElement as HTMLElement | null
  if (event.key === '/' && !selectedId.value && !help.value && !accountOpen.value && !mobileNav.value && !event.ctrlKey && !event.metaKey && !element?.isContentEditable && !['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName ?? '')) {
    const search = document.querySelector<HTMLInputElement>('input[type="search"]')
    if (search) { event.preventDefault(); search.focus() }
  }
}
function desktopChanged(event: MediaQueryListEvent) { if (event.matches) mobileNav.value = false }
onMounted(() => { replaceUrl(); document.title = `${activeTitle.value} · Orderly`; window.addEventListener('popstate', restore); window.addEventListener('keydown', shortcuts); desktopMedia = window.matchMedia('(min-width: 761px)'); desktopMedia.addEventListener('change', desktopChanged) })
onUnmounted(() => { window.removeEventListener('popstate', restore); window.removeEventListener('keydown', shortcuts); desktopMedia?.removeEventListener('change', desktopChanged); clearTimeout(toastTimer) })
function pauseToast() { clearTimeout(toastTimer) }
function resumeToast() { clearTimeout(toastTimer); if (toast.value?.kind === 'success') toastTimer = setTimeout(() => toast.value = null, 6500) }
function notify(message: string, kind: 'success' | 'error' = 'success') { toast.value = { message, kind }; clearTimeout(toastTimer); if (kind === 'success') toastTimer = setTimeout(() => toast.value = null, 6500) }
function navigate(next: View) {
  returnFocusToPage = mobileNav.value
  if (next !== view.value || selectedId.value) history.pushState({}, '', routeUrl(next, filters))
  view.value = next; mobileNav.value = false; selectedId.value = null; window.scrollTo({ top: 0 })
}
function openOrders(extra: Partial<OrderFilters> = {}) {
  returnFocusToPage = mobileNav.value
  const next = normalizeFilters({ ...defaults, range: filters.range, ...extra })
  const url = routeUrl('orders', next)
  if (url !== routeUrl(view.value, filters, selectedId.value)) history.pushState({}, '', url)
  Object.assign(filters, next); view.value = 'orders'; selectedId.value = null; mobileNav.value = false; window.scrollTo({ top: 0 })
}
function updateFilters(extra: Partial<OrderFilters>) { Object.assign(filters, normalizeFilters({ ...filters, ...extra, page: extra.page ?? 1 })) }
function openOrder(id: string) { if (selectedId.value === id) return; history.pushState({ orderlyDetail: true }, '', routeUrl(view.value, filters, id)); selectedId.value = id }
function closeOrder() { if (closingOrder) return; if (history.state?.orderlyDetail) { closingOrder = true; history.back() } else { selectedId.value = null; replaceUrl() } }
function focusMenuTrigger(event: Event) { event.preventDefault(); if (returnFocusToPage) { returnFocusToPage = false; nextTick(() => heading.value?.focus({ preventScroll: true })); return } const trigger = document.getElementById('mobile-menu-trigger'); if (trigger?.offsetParent) trigger.focus(); else heading.value?.focus({ preventScroll: true }) }
const refresh = useMutation({ mutationFn: () => api<{ message: string }>('/reconcile', { method: 'POST' }), onSuccess: async result => { await client.invalidateQueries(); notify(result.message) }, onError: error => notify(error.message, 'error') })
</script>

<template>
  <a class="skip-link" href="#page-title">Ir para o conteúdo</a>
  <div class="app-layout" :class="{ 'chat-page': view === 'analysis' }">
    <aside class="sidebar sidebar-desktop" aria-label="Navegação principal"><SidebarContent :view="view" :filters="filters" @navigate="navigate" @help="help = true" @account="openAccount" /></aside>
    <DialogRoot v-model:open="mobileNav"><DialogPortal><DialogOverlay class="dialog-overlay mobile-nav-overlay" /><DialogContent id="mobile-navigation" class="sidebar sidebar-mobile" @close-auto-focus="focusMenuTrigger"><DialogTitle class="sr-only">Menu de navegação</DialogTitle><DialogDescription class="sr-only">Escolha uma página do workspace.</DialogDescription><DialogClose class="mobile-nav-close" aria-label="Fechar menu"><X :size="20" /></DialogClose><SidebarContent :view="view" :filters="filters" @navigate="navigate" @help="mobileNav = false; help = true" @account="openAccount" /></DialogContent></DialogPortal></DialogRoot>

    <div class="workspace-main">
      <header class="topbar"><div class="breadcrumb"><Button id="mobile-menu-trigger" :aria-expanded="mobileNav" aria-controls="mobile-navigation" class="mobile-menu" variant="ghost" size="icon" aria-label="Abrir menu" @click="mobileNav = true"><Menu :size="20" /></Button><span class="breadcrumb-home">Workspace</span><ChevronRight :size="13" /><span>{{ activeTitle }}</span></div><div class="topbar-actions"><span class="environment-label"><span />{{ view === 'connections' ? 'Configuração de integrações' : 'Demonstração local' }}</span><Button variant="ghost" size="icon" aria-label="Ajuda e informações" @click="help = true"><HelpCircle :size="18" /></Button><ProfileMenu compact @action="openAccount" /></div></header>
      <div v-if="view !== 'connections'" class="demo-strip"><FlaskConical :size="14" /><span><strong>Modo demonstração.</strong> Dados fictícios para explorar a operação. Nenhuma conta real conectada.</span><button @click="help = true">Entender a prévia<ArrowUpRight :size="12" /></button></div>
      <main id="main-content" class="page-container">
        <div class="page-heading"><div><p class="eyebrow">{{ view === 'overview' ? 'VISIBILIDADE DE PONTA A PONTA' : 'OPERAÇÃO DE PEDIDOS' }}</p><h1 id="page-title" ref="heading" tabindex="-1">{{ view === 'overview' ? 'Sua operação, em perspectiva.' : view === 'orders' ? 'Cada pedido, no lugar certo.' : view === 'connections' ? 'Os canais da sua operação.' : view === 'analysis' ? 'Pergunte à IA sobre os pedidos.' : 'Do produto ao SKU correto.' }}</h1><p class="page-subtitle">{{ view === 'overview' ? 'Vendas, recebimentos e envios. Entenda o que precisa da sua atenção.' : view === 'orders' ? 'Compare as duas pontas da venda e acompanhe as exceções.' : view === 'connections' ? 'Cadastre suas contas, valide os acessos e acompanhe as etapas de ativação.' : view === 'analysis' ? 'Um chat para tirar dúvidas, analisar períodos e entender a sua operação.' : 'Equivalências que tornam a conciliação confiável, unidade por unidade.' }}</p></div><div class="heading-actions"><label v-if="view !== 'connections' && view !== 'analysis'" class="period-select" title="Filtra pela data de criação do pedido"><span class="sr-only">Período de pedidos</span><select :value="filters.range" @change="updateFilters({ range: ($event.target as HTMLSelectElement).value })"><option value="24h">Últimas 24 horas</option><option value="48h">Últimas 48 horas</option><option value="7d">Últimos 7 dias</option></select><ChevronDown :size="14" /></label><Button v-if="view === 'overview' || view === 'orders'" variant="primary" :loading="refresh.isPending.value" title="Reexecutar a comparação local; não consulta plataformas externas" @click="refresh.mutate()"><RefreshCw v-if="!refresh.isPending.value" :size="15" />{{ refresh.isPending.value ? 'Reavaliando…' : 'Reavaliar pedidos' }}</Button></div></div>

        <Transition name="page" mode="out-in"><div :key="view" class="view-stage" :class="{ 'operational-view': view !== 'overview' }">
        <Overview v-if="view === 'overview'" :range="filters.range || '7d'" @orders="openOrders" @order="openOrder" @connections="navigate('connections')" />
        <Orders v-else-if="view === 'orders'" :filters="filters" @update="updateFilters" @order="openOrder" />
        <Connections v-else-if="view === 'connections'" />
        <Products v-else-if="view === 'products'" :range="filters.range" @orders="openOrders" />
        <Analysis v-else />
        </div></Transition>
        <footer class="page-footer"><span>Orderly · Clareza em cada etapa.</span><span v-if="view === 'connections'">Configurações salvas neste workspace</span><span v-else>Horários em Brasília · Prazos da demonstração em horas corridas</span></footer>
      </main>
    </div>
    <AccountPanel v-model:open="accountOpen" :section="accountSection" @connections="accountConnections" @close-focus="focusAccountTrigger" />
    <OrderDrawer v-if="selectedId" :key="selectedId" :order-id="selectedId" @close="closeOrder" @notify="notify" />
    <Transition name="toast"><div v-if="toast" @mouseenter="pauseToast" @mouseleave="resumeToast" @focusin="pauseToast" @focusout="resumeToast" :class="['toast-message', { 'toast-error': toast.kind === 'error' }]" :role="toast.kind === 'error' ? 'alert' : 'status'"><component :is="toast.kind === 'error' ? CircleAlert : Check" :size="17" /><span>{{ toast.message }}</span><button aria-label="Fechar aviso" @click="toast = null"><X :size="17" /></button></div></Transition>
    <DialogRoot v-model:open="help"><DialogPortal><DialogOverlay class="dialog-overlay" /><DialogContent class="dialog-content"><DialogTitle class="dialog-title">{{ view === 'connections' ? 'Como conectar suas contas' : 'Uma visão da operação que estamos construindo.' }}</DialogTitle><DialogDescription class="dialog-description">{{ view === 'connections' ? 'Cadastre a conta, valide o acesso disponível e acompanhe as etapas de ativação.' : 'Esta versão permite avaliar o design e os fluxos antes de conectar as contas reais.' }}</DialogDescription><div v-if="view === 'connections'" class="help-details"><p><strong>Cadastro de contas</strong><br />Adicione uma ou várias contas da mesma plataforma. Os dados são salvos neste workspace e as chaves são protegidas no servidor.</p><p><strong>Validação de acesso</strong><br />ClickBank e Digistore24 têm teste de leitura. Outros canais mantêm a configuração pendente até a habilitação do conector ou do recebimento de relatórios.</p><p><strong>Ativação da coleta</strong><br />Validar uma chave não inicia importação automática. A primeira coleta ainda precisa ser habilitada e confirmada.</p></div><div v-else class="help-details"><p><strong>Já funciona nesta prévia</strong><br />Filtros, comparação por regra, detalhes, equivalências, anotações e revisão de pedidos. Anotações confirmadas ficam no workspace local; rascunhos ficam nesta sessão do navegador.</p><p><strong>Dados de demonstração</strong><br />Pedidos, produtos, rastreios e a falha de coleta da RedRock são fictícios. “Reavaliar” executa a comparação local e não consulta plataformas externas.</p><p><strong>Próxima etapa</strong><br />Validar acessos e relatórios de cada conta, implementar os conectores automáticos e adicionar autenticação, banco de produção e agendamento monitorado.</p></div><DialogClose as-child><Button variant="primary">Entendi</Button></DialogClose><DialogClose class="dialog-close" aria-label="Fechar informações"><X :size="19" /></DialogClose></DialogContent></DialogPortal></DialogRoot>
  </div>
</template>
