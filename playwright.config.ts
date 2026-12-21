import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './e2e', fullyParallel: false, timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:4181', trace: 'retain-on-failure' },
  projects: [ { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }, { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium', channel: 'chrome' } } ],
  webServer: { command: 'npm run preview:offline', env: { PREVIEW_PORT: '4181' }, url: 'http://127.0.0.1:4181', reuseExistingServer: !process.env.CI, timeout: 30_000 },
})
