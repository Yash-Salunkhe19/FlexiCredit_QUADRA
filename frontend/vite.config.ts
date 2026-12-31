/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// The backend's default CORS_ORIGINS allows localhost:5173, so both dev and preview use it.
const server = { port: 5173, strictPort: true, host: 'localhost' }

/**
 * Reading text from a receipt happens in the browser. Its files (about 7 MB for one browser, fetched only when a
 * worker asks for it) are served by this site instead of a public CDN. The folder carries the version, so a hosted
 * site may keep the files cached for good.
 */
const { version } = JSON.parse(readFileSync('node_modules/tesseract.js/package.json', 'utf8')) as { version: string }
const OCR = `assets/ocr-${version}`
function copyOcrFiles() {
  const to = `public/${OCR}`
  mkdirSync(to, { recursive: true })
  const copy = (from: string) => cpSync(`node_modules/${from}`, `${to}/${from.split('/').at(-1)}`)
  copy('tesseract.js/dist/worker.min.js')
  copy('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')
  for (const kind of ['', '-simd', '-relaxedsimd']) copy(`tesseract.js-core/tesseract-core${kind}-lstm.wasm.js`)
}
if (!process.env.VITEST) copyOcrFiles()

/** `--mode android`: the files Capacitor puts in the app. They call the hosted backend and always ask for the passcode. */
function android(): Plugin {
  let out = 'dist'
  return {
    name: 'flexicredit-android',
    apply: 'build',
    configResolved(config) {
      out = config.build.outDir
      const env = loadEnv('android', config.envDir || process.cwd(), 'VITE_')
      if (env.VITE_DEMO_ACCESS_GATE !== 'true' || !/^https:\/\/|^http:\/\/127\.0\.0\.1:/.test(env.VITE_API_BASE_URL ?? ''))
        throw new Error('The Android build needs VITE_API_BASE_URL (https) and VITE_DEMO_ACCESS_GATE=true. Copy .env.android.example to .env.android.')
    },
    // Android's packaging unpacks .gz files and drops the ending, so the language file is delivered unpacked.
    closeBundle() {
      const file = `${out}/${OCR}/eng.traineddata`
      writeFileSync(file, gunzipSync(readFileSync(`${file}.gz`)))
      rmSync(`${file}.gz`)
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), mode === 'android' && android()],
  define: { __OCR_FOLDER__: JSON.stringify(`/${OCR}`), __OCR_GZIP__: JSON.stringify(mode !== 'android') },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server,
  preview: server,
  test: { environment: 'jsdom', pool: 'threads', isolate: false, include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test/setup.ts'] },
}))
