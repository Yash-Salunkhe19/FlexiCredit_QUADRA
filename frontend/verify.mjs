// Full regression: types and unit tests side by side, then a build, then every browser test,
// and last the tests of a hosted demonstration, which need a backend and a build of their own.
import { spawn } from 'node:child_process'

const run = (name, args) =>
  new Promise((resolve) => {
    let out = ''
    const p = spawn(process.execPath, args, { env: { ...process.env, FORCE_COLOR: '0' } })
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('close', (code) => {
      console.log(`${code === 0 ? 'PASS' : 'FAIL'}  ${name}`)
      const lines = out.trim().split('\n')
      console.log((code === 0 ? lines.filter((l) => /passed|flaky|Tests/.test(l)) : lines.slice(-90)).join('\n'))
      resolve(code === 0)
    })
  })

const bin = (path) => `node_modules/${path}`
const first = await Promise.all([
  run('types', [bin('typescript/bin/tsc'), '--noEmit']),
  run('unit tests', [bin('vitest/vitest.mjs'), 'run']),
  run('build', [bin('vite/bin/vite.js'), 'build']),
])
const ok = first.every(Boolean) && (await run('browser tests', [bin('@playwright/test/cli.js'), 'test', ...process.argv.slice(2)]))
  && (process.argv.length > 2 || (await run('hosted demo tests', [bin('@playwright/test/cli.js'), 'test', '-c', 'playwright.access.config.ts'])))
process.exit(ok ? 0 : 1)
