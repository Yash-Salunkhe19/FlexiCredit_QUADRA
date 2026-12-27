// Serves a production build for the browser tests: files as they are, and index.html for every other address.
// Usage: node e2e/serve.mjs <folder> <port>
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'

const [folder, port] = process.argv.slice(2)
const root = resolve(folder)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }

createServer(async (request, response) => {
  const path = normalize(join(root, decodeURIComponent(new URL(request.url, 'http://localhost').pathname)))
  const file = path.startsWith(root + sep) && extname(path) ? path : join(root, 'index.html')
  try {
    const body = await readFile(file)
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(Number(port), 'localhost')
