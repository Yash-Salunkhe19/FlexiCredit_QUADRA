import { defineConfig } from '@playwright/test'

/** End-to-end tests run against the real backend, which must already be running and seeded. */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/check-backend.ts',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  // Three pages load at once here and one development backend recalculates every figure, which can take
  // about 7 seconds. A single page takes under 2 seconds.
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    channel: process.env.E2E_CHANNEL ?? 'msedge', // or "chrome"
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 120_000 },
})
