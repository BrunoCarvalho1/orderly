import { expect, test } from '@playwright/test'
import { integrationProviders, type IntegrationAccount } from '../shared/integrations'

test('configura conta pelo assistente e mantém acesso pendente até validação', async ({ page }) => {
  const accounts: IntegrationAccount[] = []
  await page.route('**/api/connections', async route => {
    if (route.request().method() === 'POST') {
      const input = route.request().postDataJSON()
      const account: IntegrationAccount = { id: 'test-account-1', providerId: input.providerId, name: input.name, settings: input.settings, configuredSecrets: ['apiKey'], status: 'pending_validation', frequencyMinutes: input.frequencyMinutes, historyDays: input.historyDays, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), lastCheckAt: null, lastVerifiedAt: null, lastCheckMessage: 'Configuração salva. O acesso ainda não foi validado.', lastSyncAt: null, collectionEnabled: false, revision: 1 }
      accounts.push(account)
      await route.fulfill({ status: 201, json: account })
    } else await route.fulfill({ json: { providers: integrationProviders, accounts } })
  })
  await page.goto('/?view=connections')
  await expect(page.locator('.demo-strip')).not.toBeVisible()
  await expect(page.getByText('Comece pela sua primeira conta', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Adicionar integração', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /Cartpanda/ }).click()
  // Guard against old CSS transforms being combined with shadcn's translate utilities.
  const bounds = await dialog.boundingBox()
  const viewport = page.viewportSize()!
  expect(bounds).not.toBeNull()
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.y).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1)
  await dialog.getByLabel('Nome desta conta', { exact: true }).fill('Loja principal')
  await dialog.getByLabel('Identificador da loja (slug)', { exact: true }).fill('loja-principal')
  await dialog.getByLabel('Chave de API', { exact: true }).fill('fake-token-only-for-browser-test')
  await dialog.getByRole('button', { name: 'Continuar', exact: true }).click()
  await expect(dialog.getByText('Será protegida ao salvar', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar configuração', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Configuração salva', exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Concluir', exact: true }).click()
  await expect(page.locator('.integration-account')).toContainText('Loja principal')
  await expect(page.locator('.integration-account')).toContainText('Aguardando validação')
  await expect(page.locator('.integration-account')).not.toContainText('fake-token-only-for-browser-test')
})

test('busca de plataformas e estados vazios podem ser recuperados', async ({ page }) => {
  await page.route('**/api/connections', route => route.fulfill({ json: { providers: integrationProviders, accounts: [] } }))
  await page.goto('/?view=connections')
  await page.getByRole('searchbox', { name: 'Buscar plataforma', exact: true }).fill('sem-plataforma-xyz')
  await expect(page.getByRole('heading', { name: 'Nenhuma plataforma encontrada', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Limpar busca', exact: true }).click()
  await expect(page.locator('.connection-card')).toHaveCount(6)
})
