import { readonly, ref } from 'vue'

export type Theme = 'light' | 'dark'
const currentTheme = ref<Theme>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

export function useTheme() {
  function setTheme(value: unknown) {
    if (value !== 'light' && value !== 'dark') return
    currentTheme.value = value
    document.documentElement.dataset.theme = value
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value === 'dark' ? '#101a18' : '#122d2b')
    try { localStorage.setItem('orderly.theme', value) } catch { /* Keep the selection for this session if storage is unavailable. */ }
  }
  return { theme: readonly(currentTheme), setTheme }
}
