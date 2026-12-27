import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

// Browser tests use their own ports and their own database (see e2e/backend.py), so they never touch the demo data
// or the app someone may have open on port 5173.
export const API_PORT = 8011
const APP = 'http://127.0.0.1:5183' // not "localhost": Windows tries IPv6 first, which adds about 0.2 s to each connection
process.env.VITE_API_BASE_URL = `http://127.0.0.1:${API_PORT}`
export const python = process.env.E2E_PYTHON ?? ['../backend/.venv/Scripts/python.exe', '../backend/.venv/bin/python'].find((p) => existsSync(p)) ?? 'python'
const BUILD = 'node_modules/.e2e-dist'

export default defineConfig({
  testDir: 'e2e',
  globalTeardown: './e2e/teardown.ts',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  // Three pages load at once here and one development backend recalculates every figure, which can take
  // about 7 seconds. A single page takes under 2 seconds.
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: APP,
    channel: process.env.E2E_CHANNEL ?? 'msedge', // or "chrome"
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  webServer: [
    { command: `"${python}" e2e/backend.py ${API_PORT} ${APP}`, url: `http://127.0.0.1:${API_PORT}/docs`, reuseExistingServer: false, timeout: 60_000 },
    { command: `node node_modules/vite/bin/vite.js build --outDir ${BUILD} --emptyOutDir --logLevel error && node e2e/serve.mjs ${BUILD} ${new URL(APP).port}`, url: APP, reuseExistingServer: false, timeout: 60_000 },
  ],
})
