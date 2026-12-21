<script setup lang="ts">
import { computed } from 'vue'
import { Button as ShadcnButton } from './button'
import { LoaderCircle } from 'lucide-vue-next'
const props = withDefaults(defineProps<{ variant?: 'primary' | 'outline' | 'ghost' | 'soft'; size?: 'default' | 'sm' | 'icon'; class?: string; type?: 'button' | 'submit' | 'reset'; loading?: boolean; disabled?: boolean }>(), { variant: 'primary', size: 'default', type: 'button', loading: false, disabled: false })
const mappedVariant = computed(() => props.variant === 'primary' ? 'default' : props.variant === 'soft' ? 'secondary' : props.variant)
</script>
<template><ShadcnButton :type="props.type" :variant="mappedVariant" :size="size" :disabled="disabled || loading" :aria-busy="loading || undefined" :class="['app-button', props.class]"><LoaderCircle v-if="loading" :size="15" class="spinning" aria-hidden="true" /><slot /></ShadcnButton></template>
