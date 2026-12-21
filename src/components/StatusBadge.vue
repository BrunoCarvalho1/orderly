<script setup lang="ts">
import { Badge } from './ui/badge'
import { Check, Clock3, AlertCircle, CircleDashed, PackageCheck, Tags } from 'lucide-vue-next'
import { statusMeta, type OrderStatus } from '../../shared/types'
defineProps<{ status: OrderStatus }>()
const icons = { success: PackageCheck, danger: AlertCircle, warning: Clock3, info: Tags, neutral: CircleDashed }
</script>
<template><Badge variant="outline" :class="['badge', `badge-${statusMeta[status].severity}`]"><component :is="icons[statusMeta[status].severity] ?? Check" :size="12" aria-hidden="true" />{{ statusMeta[status].label }}</Badge></template>
