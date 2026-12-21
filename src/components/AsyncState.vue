<script setup lang="ts">
import { Skeleton } from './ui/skeleton'
import { AlertCircle, Inbox, RefreshCw } from 'lucide-vue-next'
import Button from './ui/Button.vue'
defineProps<{ loading?: boolean; error?: Error | null; hasData?: boolean; refreshing?: boolean; empty?: boolean; title?: string; description?: string }>()
defineEmits<{ retry: [] }>()
</script>
<template>
  <div v-if="loading && !hasData" class="loading-state" role="status" aria-label="Carregando dados"><Skeleton v-for="i in 4" :key="i" class="skeleton" /><span class="sr-only">Carregando dados da operação</span></div>
  <div v-else-if="error && !hasData" class="empty-state" role="alert"><AlertCircle :size="30" /><h3>Não foi possível carregar</h3><p>{{ error.message }}</p><Button variant="outline" :loading="refreshing" @click="$emit('retry')"><RefreshCw v-if="!refreshing" :size="15" />Tentar novamente</Button></div>
  <div v-else-if="empty" class="empty-state"><Inbox :size="32" /><h3>{{ title || 'Nenhum pedido encontrado' }}</h3><p>{{ description || 'Tente outro termo de busca ou ajuste os filtros.' }}</p><slot name="action" /></div>
  <template v-else><div v-if="error" class="inline-notice notice-error" role="alert"><AlertCircle :size="16" /><span><strong>Exibindo dados anteriores.</strong> {{ error.message }}</span><Button variant="outline" size="sm" :loading="refreshing" @click="$emit('retry')">Tentar novamente</Button></div><slot /></template>
</template>
