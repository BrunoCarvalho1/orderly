<script setup lang="ts">
import Button from './ui/Button.vue'
function reload() { window.location.reload() }
</script>
<template><div class="empty-state" role="alert"><h2>Esta página não terminou de carregar</h2><p>Seus filtros foram preservados no endereço. Recarregue para tentar novamente.</p><Button variant="outline" @click="reload">Recarregar página</Button></div></template>
