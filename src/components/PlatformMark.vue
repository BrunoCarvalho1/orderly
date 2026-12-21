<script setup lang="ts">
defineProps<{ name: string; small?: boolean }>()
const letters: Record<string, string> = { Cartpanda: 'cp', BuyGoods: 'bg', ClickBank: 'cb', Digistore24: 'd24', ShipOffers: 'so', RedRock: 'rr' }
</script>
<template><span :class="['platform-mark', name.toLowerCase(), { small }]" aria-hidden="true">{{ letters[name] || name.slice(0, 2) }}</span></template>
