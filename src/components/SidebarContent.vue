<script setup lang="ts">
import { Sparkles, Package, LayoutDashboard, ArrowLeftRight, Cable, Boxes, ChevronRight, FlaskConical, HelpCircle, ArrowUpRight } from 'lucide-vue-next'
import { routeUrl, viewLabels, type View } from '../../shared/ux'
import type { OrderFilters } from '../../shared/types'
const props = defineProps<{ view: View; filters: OrderFilters }>()
const emit = defineEmits<{ navigate: [view: View]; help: [] }>()
const icons = { overview: LayoutDashboard, orders: ArrowLeftRight, connections: Cable, products: Boxes, analysis: Sparkles }
function follow(event: MouseEvent, view: View) { if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return; event.preventDefault(); emit('navigate', view) }
</script>
<template>
  <a :href="routeUrl('overview', props.filters)" class="brand" @click="follow($event, 'overview')"><span class="brand-symbol"><Package :size="23" :stroke-width="1.7" /></span><span>orderly<span class="brand-dot">.</span></span></a>
  <div class="workspace-selector" title="Workspace de demonstração; seleção de empresa ainda não está disponível"><span class="workspace-avatar">W</span><span><strong>Wellness Operations</strong><small>{{ view === 'connections' ? 'Gerenciar integrações' : 'Ambiente de demonstração' }}</small></span></div>
  <p class="nav-caption">WORKSPACE</p>
  <nav aria-label="Páginas do workspace"><a v-for="(label, id) in viewLabels" :key="id" :href="routeUrl(id, props.filters)" :aria-current="view === id ? 'page' : undefined" :class="['nav-item', { active: view === id }]" @click="follow($event, id)"><component :is="icons[id]" :size="18" :stroke-width="1.7" /><span>{{ label }}</span><ChevronRight v-if="view === id" :size="14" class="nav-chevron" /></a></nav>
  <div class="sidebar-bottom"><div class="sidebar-note"><span class="pulse-dot" /><strong>Menos planilhas.<br />Mais visibilidade.</strong><p>Acompanhe o caminho de cada pedido, em um só lugar.</p><span class="sidebar-tag"><FlaskConical :size="12" />{{ view === 'connections' ? 'Conecte suas contas' : 'Prévia do produto' }}</span></div><button class="sidebar-help" @click="$emit('help')"><HelpCircle :size="17" />{{ view === 'connections' ? 'Ajuda com integrações' : 'Sobre esta demonstração' }}<ArrowUpRight :size="14" /></button><div class="sidebar-profile"><span class="profile-avatar">BC</span><span><strong>Bruno Carvalho</strong><small>{{ view === 'connections' ? 'Workspace local' : 'Workspace local · demonstração' }}</small></span></div></div>
</template>
