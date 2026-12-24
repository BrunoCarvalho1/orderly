<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem } from 'reka-ui'
import { ChevronsUpDown, UserRound, Settings2, LogOut, Sun, Moon, Check } from 'lucide-vue-next'
import { useTheme } from '../lib/theme'
const { theme, setTheme } = useTheme()
defineProps<{ compact?: boolean }>()
defineEmits<{ action: [section: 'account' | 'settings' | 'logout'] }>()
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <button type="button" :class="['profile-trigger', { compact }]" aria-label="Abrir menu da conta de Bruno Carvalho">
        <span class="profile-avatar" aria-hidden="true">BC</span>
        <span v-if="!compact" class="profile-identity"><strong>Bruno Carvalho</strong><small>Minha conta</small></span>
        <ChevronsUpDown v-if="!compact" :size="15" class="profile-chevron" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="profile-popover" :side="compact ? 'bottom' : 'top'" :align="compact ? 'end' : 'start'" :side-offset="10" :collision-padding="12">
        <DropdownMenuLabel class="profile-menu-label"><span class="profile-avatar" aria-hidden="true">BC</span><span><strong>Bruno Carvalho</strong><small>Perfil de demonstração</small></span></DropdownMenuLabel>
        <DropdownMenuSeparator class="profile-menu-separator" />
        <DropdownMenuItem class="profile-menu-item" @select="$emit('action', 'account')"><UserRound :size="17" /><span>Minha conta</span></DropdownMenuItem>
        <DropdownMenuItem class="profile-menu-item" @select="$emit('action', 'settings')"><Settings2 :size="17" /><span>Configurações</span></DropdownMenuItem>
        <DropdownMenuSeparator class="profile-menu-separator" />
        <DropdownMenuLabel class="theme-menu-label">Aparência</DropdownMenuLabel>
        <DropdownMenuRadioGroup class="theme-options" :model-value="theme" @update:model-value="setTheme">
          <DropdownMenuRadioItem value="light" class="theme-option" @select.prevent><Sun :size="16" /><span>Claro</span><Check v-if="theme === 'light'" :size="13" /></DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" class="theme-option" @select.prevent><Moon :size="16" /><span>Escuro</span><Check v-if="theme === 'dark'" :size="13" /></DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator class="profile-menu-separator" />
        <DropdownMenuItem class="profile-menu-item profile-menu-logout" @select="$emit('action', 'logout')"><LogOut :size="17" /><span>Sair</span><small>Em breve</small></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style>
.profile-trigger { display:flex; width:100%; align-items:center; gap:10px; border:1px solid transparent; background:transparent; color:#eaf2eb; border-radius:10px; padding:11px 9px; text-align:left; transition:background 160ms,border-color 160ms; }
.profile-trigger:hover,.profile-trigger[data-state=open] { background:#25443d; border-color:#3b594e; }
.profile-identity { min-width:0; flex:1; }
.profile-identity strong { display:block; font-size:13px; font-weight:600; }
.profile-identity small { display:block; font-size:11px; color:#acc3b5; margin-top:2px; }
.profile-chevron { color:#9ab3a5; }
.profile-trigger.compact { width:36px; height:36px; padding:2px; border-radius:50%; }
.profile-trigger.compact:hover,.profile-trigger.compact[data-state=open] { background:#eaf1e3; border-color:#bccfb2; }
.profile-popover { z-index:80; width:260px; max-width:calc(100vw - 24px); padding:6px; border:1px solid #dce5dc; border-radius:14px; background:#fff; color:#294437; box-shadow:0 14px 40px #142e2926,0 3px 8px #142e290a; transform-origin:var(--reka-dropdown-menu-content-transform-origin);  }
.profile-popover[data-state="open"] { animation:profile-appear 150ms ease-out both; }
.profile-popover[data-state="closed"] { animation:profile-disappear 150ms ease-in both; pointer-events:none; }
.profile-menu-label { display:flex; gap:11px; align-items:center; padding:12px 10px; }
.profile-menu-label strong { display:block; font-size:13px; font-weight:600; }
.profile-menu-label small { display:block; color:#748376; font-size:11px; margin-top:3px; }
.profile-menu-item { display:flex; align-items:center; gap:11px; min-height:42px; padding:10px 11px; border-radius:8px; font-size:13px; cursor:pointer; outline:none; user-select:none; }
.profile-menu-item[data-highlighted] { background:#f0f6e9; color:#234c36; }
.profile-menu-item small { margin-left:auto; font-size:10px; padding:2px 6px; border-radius:4px; background:#f2f4ef; color:#7d897a; }
.profile-menu-separator { height:1px; background:#edf0e9; margin:5px; }
.profile-menu-logout { color:#9a5246; }
.profile-menu-logout[data-highlighted] { background:#fcf1ed; color:#8e4337; }
@keyframes profile-appear { from { opacity:0; transform:translateY(3px) scale(.98); } to { opacity:1; transform:none; } }
@keyframes profile-disappear { from { opacity:1; transform:none; } to { opacity:0; transform:translateY(3px) scale(.98); } }
@media(prefers-reduced-motion:reduce) { .profile-popover[data-state] { animation:none; } .profile-trigger { transition:none; } }
</style>
