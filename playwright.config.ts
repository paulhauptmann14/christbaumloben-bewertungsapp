import { defineConfig, devices } from '@playwright/test'
import { E2E_CRON_SECRET } from './e2e/constants'

// E2E_PORT: another port when 3100 is taken by another project (its server would be reused by mistake)
const PORT = Number(process.env.E2E_PORT ?? 3100)

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // One worker: the tests run against the real Supabase project and clean up by name after each test
  workers: 1,
  globalSetup: './e2e/global-teardown.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Uses the installed Google Chrome – no browser download needed
    channel: 'chrome',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 834, height: 1194 }, hasTouch: true } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { CRON_SECRET: E2E_CRON_SECRET },
    timeout: 240_000,
  },
})
