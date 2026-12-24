import { createApp } from 'vue'
import { VueQueryPlugin, QueryClient } from '@tanstack/vue-query'
import App from './App.vue'
import './styles.css'
import './theme.css'
import './dark-theme.css'
import { ApiError } from './lib/api'

createApp(App).use(VueQueryPlugin, { queryClient: new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (count, error) => count < 1 && error instanceof ApiError && error.status >= 500, refetchOnWindowFocus: false } } }) }).mount('#app')
