<script setup lang="ts">
defineProps<{ name: string; small?: boolean }>()
const letters: Record<string, string> = { Cartpanda: 'CP', BuyGoods: 'BG', ClickBank: 'CB', Digistore24: 'D24', JVZoo: 'JVZ', ShipOffers: 'SO', RedRock: 'RR' }
</script>
<template><span :class="['platform-mark', name.toLowerCase(), { small }]" aria-hidden="true">{{ (letters[name] || name.slice(0, 2)).toUpperCase() }}</span></template>
