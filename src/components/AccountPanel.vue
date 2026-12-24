<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { UserRound, Settings2, LogOut, X, Building2, ShieldCheck, ArrowUpRight, Globe2 } from 'lucide-vue-next'
import Button from './ui/Button.vue'
defineProps<{ open: boolean; section: 'account' | 'settings' | 'logout' }>()
defineEmits<{ 'update:open': [value: boolean]; connections: []; 'close-focus': [event: Event] }>()
const titles = { account: 'Minha conta', settings: 'Configurações', logout: 'Saída da conta' }
const icons = { account: UserRound, settings: Settings2, logout: LogOut }
</script>

<template>
  <DialogRoot :open="open" @update:open="$emit('update:open', $event)">
    <DialogPortal><DialogOverlay class="dialog-overlay account-overlay" />
      <DialogContent class="account-panel" @close-auto-focus="$emit('close-focus', $event)">
        <header class="account-panel-header"><span class="account-section-icon"><component :is="icons[section]" :size="21" /></span><span class="account-preview">Prévia</span><DialogClose class="account-close" aria-label="Fechar painel da conta"><X :size="19" /></DialogClose></header>
        <DialogTitle class="account-title">{{ titles[section] }}</DialogTitle>
        <DialogDescription class="account-description">{{ section === 'account' ? 'Seu perfil pessoal, separado da operação da empresa.' : section === 'settings' ? 'O contexto da sua operação e as preferências do ambiente.' : 'O encerramento de sessão ficará disponível com a autenticação.' }}</DialogDescription>
        <div class="account-panel-body">
          <template v-if="section === 'account'">
            <div class="account-person"><span class="account-avatar">BC</span><div><strong>Bruno Carvalho</strong><p>Perfil de demonstração</p></div></div>
            <dl class="account-details"><div><dt>Nome de exibição</dt><dd>Bruno Carvalho</dd></div><div><dt>E-mail da conta</dt><dd class="account-muted">Disponível após conectar a autenticação</dd></div></dl>
            <div class="account-info"><ShieldCheck :size="19" /><div><strong>Acesso à sua conta</strong><p>Login, edição do perfil e segurança serão habilitados na etapa de autenticação.</p></div></div>
          </template>
          <template v-else-if="section === 'settings'">
            <section class="account-setting-card"><div class="account-setting-title"><Building2 :size="18" /><h2>Workspace atual</h2><span>Demonstração</span></div><strong class="account-workspace-name">Wellness Operations</strong><p>Contas de vendas, fornecedores e integrações pertencem a este workspace.</p><button type="button" class="account-text-button" @click="$emit('connections')">Gerenciar integrações<ArrowUpRight :size="15" /></button></section>
            <section class="account-setting-card"><div class="account-setting-title"><Globe2 :size="18" /><h2>Idioma e região</h2></div><dl class="account-details"><div><dt>Idioma da interface</dt><dd>Português · Brasil</dd></div><div><dt>Fuso horário da operação</dt><dd>Brasília · America/Sao_Paulo</dd></div></dl></section>
            <p class="account-footnote">Troca de empresa e permissões de equipe serão disponibilizadas com o gerenciamento de acessos.</p>
          </template>
          <div v-else class="account-logout-state"><span><LogOut :size="25" /></span><h2>Nenhuma sessão ativa</h2><p>Você está explorando um ambiente de demonstração. Quando o login estiver conectado, será possível encerrar sua sessão por este menu.</p></div>
        </div>
        <footer class="account-panel-footer"><span>{{ section === 'logout' ? 'Autenticação ainda não conectada' : 'Visualização do ambiente atual' }}</span><DialogClose as-child><Button variant="outline">{{ section === 'logout' ? 'Voltar' : 'Concluir' }}</Button></DialogClose></footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style>
.account-panel { position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); z-index:70; width:min(520px,calc(100vw - 32px)); max-height:calc(100dvh - 32px); overflow:auto; background:#fff; border:1px solid #e1e8dc; border-radius:18px; color:#294236; box-shadow:0 24px 80px #112c2930; padding:26px 28px 0; }
.account-panel[data-state="open"] { animation:account-appear 150ms ease-out both; }
.account-panel[data-state="closed"] { animation:account-disappear 150ms ease-in both; }
.dialog-overlay.account-overlay[data-state="closed"] { animation:account-disappear 150ms ease-in both; }
.account-panel-header { display:flex; align-items:center; gap:10px; margin-bottom:18px; }
.account-section-icon { display:grid; place-items:center; width:42px; height:42px; border:1px solid #e0ebd4; border-radius:12px; background:#f1f7e9; color:#4a7041; }
.account-preview { font-size:11px; color:#6b815a; background:#f1f6ec; border-radius:5px; padding:3px 8px; }
.account-close { margin-left:auto; display:grid; place-items:center; width:32px; height:32px; background:transparent; border:0; border-radius:7px; color:#71816e; }
.account-close:hover { background:#f1f5ee; }
.account-title { font-size:24px; letter-spacing:-.6px; font-weight:600; }
.account-description { margin-top:7px; color:#738170; font-size:13px; line-height:1.65; }
.account-panel-body { padding:24px 0; }
.account-person { display:flex; align-items:center; gap:14px; padding:18px; background:#f7f9f3; border:1px solid #e7ecdf; border-radius:11px; margin-bottom:21px; }
.account-avatar { display:grid; place-items:center; width:50px; height:50px; background:#dceec8; color:#42673a; border:3px solid #fff; border-radius:50%; font-size:17px; font-weight:600; }
.account-person strong { font-size:15px; font-weight:600; }
.account-person p { font-size:12px; color:#798671; margin-top:3px; }
.account-details { margin:0; }
.account-details > div { padding:12px 0; border-bottom:1px solid #edf1e7; }
.account-details > div:last-child { border-bottom:0; }
.account-details dt { color:#778570; font-size:12px; margin-bottom:5px; }
.account-details dd { margin:0; font-size:14px; overflow-wrap:anywhere; }
.account-details dd.account-muted { font-size:13px; color:#7b8775; }
.account-info { display:flex; align-items:flex-start; gap:10px; padding:14px; margin-top:18px; background:#f5f7f1; border-radius:9px; color:#728465; }
.account-info svg { margin-top:2px; }
.account-info strong { font-size:12px; color:#4b6640; font-weight:600; }
.account-info p { font-size:12px; line-height:1.7; margin-top:4px; }
.account-setting-card { padding:17px; border:1px solid #e3eadb; border-radius:11px; margin-bottom:14px; }
.account-setting-title { display:flex; align-items:center; gap:9px; color:#75876b; margin-bottom:14px; }
.account-setting-title h2 { font-size:13px; font-weight:600; }
.account-setting-title > span { margin-left:auto; font-size:10px; color:#809271; }
.account-workspace-name { font-size:15px; font-weight:600; }
.account-setting-card > p { font-size:12px; line-height:1.7; color:#788772; margin-top:6px; }
.account-text-button { display:inline-flex; align-items:center; gap:7px; padding:0; min-height:34px; margin-top:12px; background:none; border:0; color:#416f38; font-size:12px; font-weight:600; border-radius:4px; }
.account-text-button:hover { text-decoration:underline; text-underline-offset:3px; }
.account-footnote { font-size:12px; color:#7a8974; line-height:1.7; }
.account-panel-footer { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:17px 28px; margin:0 -28px; border-top:1px solid #e6ecde; background:#fafbf7; }
.account-panel-footer > span { color:#849079; font-size:11px; }
.account-logout-state { text-align:center; padding:12px 8px 20px; }
.account-logout-state > span { display:grid; place-items:center; width:60px; height:60px; margin:0 auto 18px; color:#a16d52; background:#faf1e9; border-radius:50%; }
.account-logout-state h2 { font-size:17px; margin-bottom:10px; }
.account-logout-state p { color:#7c8875; font-size:13px; line-height:1.8; }
@keyframes account-disappear { from { opacity:1; } to { opacity:0; } }
@keyframes account-appear { from { opacity:0; } to { opacity:1; } }
@media(max-width:760px) { .account-panel { padding:20px 20px 0; border-radius:14px; } .account-panel-footer { margin:0 -20px; padding:15px 20px; } .account-title { font-size:22px; } }
@media(prefers-reduced-motion:reduce) { .account-panel[data-state], .dialog-overlay.account-overlay[data-state] { animation:none; } }
</style>
