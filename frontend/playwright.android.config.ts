import { defineConfig } from '@playwright/test'
import access from './playwright.access.config'

// The Android build in a desktop browser that pretends to be Capacitor's web view, with the same protected backend as
// the hosted demo tests. This checks the web part of the app only: it does not replace a test on a phone.
const BUILD = 'node_modules/.e2e-android-dist'
const [backend, site] = access.webServer as { command: string }[]

export default defineConfig({
  ...access,
  testMatch: 'android.app.ts',
  webServer: [backend, { ...site, command: site!.command.replaceAll('node_modules/.e2e-access-dist', BUILD).replace(' build ', ' build --mode android ') }] as typeof access.webServer,
})
