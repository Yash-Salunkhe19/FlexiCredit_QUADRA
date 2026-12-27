import { randomBytes } from 'node:crypto'
import base, { API_PORT, python } from './playwright.config'
import { defineConfig } from '@playwright/test'

// A rehearsal of the hosted demonstration: the backend in production mode with a passcode, and a build that asks for it.
// The passcode is made up for each run. Playwright loads this file once per process, so the first one hands it on.
export const PASSCODE = (process.env.E2E_PASSCODE ??= `test-${randomBytes(12).toString('hex')}`)
const BUILD = 'node_modules/.e2e-access-dist'
const APP = base.use!.baseURL!

export default defineConfig({
  ...base,
  testMatch: 'access.hosted.ts',
  workers: 2,
  webServer: [
    {
      command: `"${python}" e2e/backend.py ${API_PORT} ${APP}`, url: `http://127.0.0.1:${API_PORT}/api/v1/health`, reuseExistingServer: false, timeout: 60_000,
      env: { E2E_APP_ENV: 'production', DEMO_ACCESS_TOKEN: PASSCODE },
    },
    {
      command: `node node_modules/vite/bin/vite.js build --outDir ${BUILD} --emptyOutDir --logLevel error && node e2e/serve.mjs ${BUILD} ${new URL(APP).port}`, url: APP, reuseExistingServer: false, timeout: 60_000,
      env: { VITE_DEMO_ACCESS_GATE: 'true' },
    },
  ],
})
