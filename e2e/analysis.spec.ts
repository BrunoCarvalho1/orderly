import { expect, test } from '@playwright/test'

test('chat é o foco da aba e o envio aguarda a conexão da IA', async ({ page }) => {
  await page.goto('/?view=analysis')
  await expect(page.getByRole('heading', { name: 'Pergunte à IA sobre os pedidos.', exact: true })).toBeVisible()
  await expect(page.getByRole('log', { name: 'Mensagens da conversa' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enviar mensagem', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: /Análise por produto/ }).click()
  await expect(page.getByLabel('Mensagem para a IA', { exact: true })).toHaveValue('Quais produtos concentram as exceções e o que vale investigar?')
  await page.getByRole('button', { name: 'Sobre a conexão', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Conectar a IA ao chat')
  await page.getByRole('button', { name: 'Entendi', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('chat vazio cabe na janela e mantém o campo de mensagem visível ao redimensionar', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Os tamanhos móveis também são verificados neste cenário.')
  await page.goto('/?view=analysis')
  await expect(page.getByRole('heading', { name: 'Assistente de pedidos', exact: true })).toBeVisible()
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 934, height: 650 }, { width: 390, height: 844 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(size)
    await expect.poll(async () => page.evaluate(() => {
      const transcript = document.querySelector<HTMLElement>('.chat-transcript')!
      const composer = document.querySelector('.chat-composer')!.getBoundingClientRect()
      return { pageFits: document.documentElement.scrollHeight <= innerHeight + 1, emptyFits: transcript.scrollHeight <= transcript.clientHeight + 1, composerFits: composer.top >= 0 && composer.bottom <= innerHeight + 1 }
    }), { message: `Chat vazio em ${size.width}×${size.height}` }).toEqual({ pageFits: true, emptyFits: true, composerFits: true })
  }
})

test('contexto por datas e rascunho são preservados ao navegar', async ({ page }, testInfo) => {
  async function navigate(label: string) {
    if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Abrir menu', exact: true }).click()
    await page.getByRole('link', { name: label, exact: true }).click()
  }
  await page.goto('/?view=analysis')
  await page.getByRole('button', { name: 'Alterar contexto', exact: true }).click()
  await page.getByLabel('Período', { exact: true }).selectOption('custom')
  await page.getByLabel('Data inicial', { exact: true }).fill('2025-01-01')
  await page.getByLabel('Data final', { exact: true }).fill('2025-01-02')
  await page.getByLabel('Plataforma', { exact: true }).selectOption('ClickBank')
  await page.getByRole('button', { name: 'Aplicar contexto', exact: true }).click()
  await expect(page.locator('.analysis-active-scope')).toContainText('01/01/2025 a 02/01/2025')
  await page.getByLabel('Mensagem para a IA', { exact: true }).fill('Quero entender os envios deste período.')
  await navigate('Visão geral')
  await expect(page.getByRole('heading', { name: 'Sua operação, em perspectiva.', exact: true })).toBeVisible()
  await navigate('Chat com IA')
  await expect(page.getByLabel('Mensagem para a IA', { exact: true })).toHaveValue('Quero entender os envios deste período.')
  await expect(page.locator('.analysis-active-scope')).toContainText('ClickBank')
  await page.getByRole('button', { name: 'Dados do período', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Sem pedidos neste recorte')
})

test('conversa exibe múltiplas mensagens, mantém histórico e permite outra conversa', async ({ page }) => {
  await page.route('**/api/analysis?*', async route => {
    const response = await route.fetch()
    const data = await response.json()
    await route.fulfill({ json: { ...data, provider: { connected: true, name: 'Provedor de teste' } } })
  })
  const turns: { question: string; conversationId: string }[] = []
  await page.route('**/api/analysis/jobs', async route => {
    const input = route.request().postDataJSON()
    turns.push(input)
    const response = await page.request.get('/api/analysis')
    const { snapshot } = await response.json()
    await route.fulfill({ json: { id: `test-job-${turns.length}`, createdAt: new Date().toISOString(), status: 'completed', mode: 'ai', question: input.question, conversationId: input.conversationId, snapshot, text: `Resposta de teste ${turns.length}.` } })
  })
  await page.goto('/?view=analysis')
  await page.getByLabel('Mensagem para a IA', { exact: true }).fill('Como estão os pedidos?')
  await page.getByRole('button', { name: 'Enviar mensagem', exact: true }).click()
  await expect(page.locator('.chat-answer')).toHaveText('Resposta de teste 1.')
  await page.getByLabel('Mensagem para a IA', { exact: true }).fill('E quais produtos devo conferir?')
  await page.getByRole('button', { name: 'Enviar mensagem', exact: true }).click()
  await expect(page.locator('.chat-answer')).toHaveCount(2)
  await expect(page.locator('.chat-message-user')).toHaveCount(2)
  expect(turns[0].conversationId).toBe(turns[1].conversationId)
  await page.getByRole('button', { name: 'Nova conversa', exact: true }).click()
  await expect(page.locator('.chat-message-user')).toHaveCount(0)
  await expect(page.getByLabel('Mensagem para a IA', { exact: true })).toHaveValue('')
  await page.getByLabel('Conversa', { exact: true }).selectOption(turns[0].conversationId)
  await expect(page.locator('.chat-answer')).toHaveCount(2)
})

test('resposta em processamento pode ser retomada ao voltar ao chat', async ({ page }, testInfo) => {
  const response = await page.request.get('/api/analysis')
  const overview = await response.json()
  let released = false
  const job = { id: 'pending-chat-job', createdAt: new Date().toISOString(), status: 'running', mode: 'ai', question: 'Confira os envios.', snapshot: overview.snapshot }
  await page.route('**/api/analysis?*', route => route.fulfill({ json: { ...overview, provider: { connected: true, name: 'Teste' } } }))
  await page.route('**/api/analysis/jobs', route => route.fulfill({ json: job }))
  await page.route('**/api/analysis/jobs/pending-chat-job', route => route.fulfill({ json: released ? { ...job, status: 'completed', text: 'Resposta retomada na conversa.' } : job }))
  async function navigate(label: string) {
    if (testInfo.project.name === 'mobile') await page.getByRole('button', { name: 'Abrir menu', exact: true }).click()
    await page.getByRole('link', { name: label, exact: true }).click()
  }
  await page.goto('/?view=analysis')
  await page.getByLabel('Mensagem para a IA', { exact: true }).fill('Confira os envios.')
  await page.getByRole('button', { name: 'Enviar mensagem', exact: true }).click()
  await expect(page.locator('.chat-thinking')).toBeVisible()
  await navigate('Visão geral')
  await expect(page.getByRole('heading', { name: 'Sua operação, em perspectiva.', exact: true })).toBeVisible()
  released = true
  await navigate('Chat com IA')
  await expect(page.locator('.chat-answer')).toContainText('Resposta retomada na conversa.')
})
