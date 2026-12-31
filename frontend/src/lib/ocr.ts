import type { Bbox, Page, Worker } from 'tesseract.js'
import { afterRupeeSign, findAmount, parseReceipt, type ReceiptDetails } from './receipt'

declare const __OCR_FOLDER__: string
declare const __OCR_GZIP__: boolean
const LIMIT = 120_000

/** A plain grey picture of a sensible size, dark text on light: easier to read and lighter on a cheap phone. */
async function prepare(image: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(image)
  const scale = Math.min(Math.max(1, 1080 / bitmap.width), 1600 / bitmap.width, Math.sqrt(5_000_000 / (bitmap.width * bitmap.height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.fillStyle = 'white'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height)
  const d = pixels.data
  let sum = 0
  for (let i = 0; i < d.length; i += 4) sum += d[i] = d[i + 1] = d[i + 2] = Math.round(0.3 * d[i]! + 0.59 * d[i + 1]! + 0.11 * d[i + 2]!)
  if (sum / (d.length / 4) < 110) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i]!
  c.putImageData(pixels, 0, 0)
  return canvas
}

/** Looks for a rupee sign the reader missed, largest figures first, and reads the figure after it on its own. */
async function amountAfterSign(worker: Worker, canvas: HTMLCanvasElement, page: Page): Promise<string | undefined> {
  const lines = (page.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines)
  const tall = (b: Bbox) => b.y1 - b.y0
  const figures = lines.flatMap(({ words }) => words.flatMap((w, i) => {
    if (!/^\D?\d[\d,.]*$/.test(w.text)) return []
    // With a space after it, the sign is a word of its own.
    const before = words[i - 1]
    const sign = before && before.text.length <= 2 && w.bbox.x0 - before.bbox.x1 < tall(w.bbox) ? before.bbox : w.bbox
    return [{ x0: sign.x0, y0: Math.min(sign.y0, w.bbox.y0), x1: w.bbox.x1, y1: Math.max(sign.y1, w.bbox.y1) }]
  })).sort((a, b) => tall(b) - tall(a)).slice(0, 8)
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  for (const bbox of figures) {
    const edge = Math.round(tall(bbox) * 0.25)
    const x = Math.max(0, bbox.x0 - edge), y = Math.max(0, bbox.y0 - 2)
    const width = Math.min(canvas.width, bbox.x1 + edge) - x, height = Math.min(canvas.height, bbox.y1 + 2) - y
    const { data } = c.getImageData(x, y, width, height)
    const from = afterRupeeSign(data.filter((_, i) => i % 4 === 0), width, height)
    if (from == null) continue
    // A copy with a white margin, because the reader is poor at text that touches the edge.
    const alone = document.createElement('canvas')
    alone.width = width - from + 40
    alone.height = height + 40
    const a = alone.getContext('2d')!
    a.fillStyle = 'white'
    a.fillRect(0, 0, alone.width, alone.height)
    a.drawImage(canvas, x + from, y, width - from, height, 20, 20, width - from, height)
    await worker.setParameters({ tessedit_char_whitelist: '0123456789,.', tessedit_pageseg_mode: '7' as never })
    const text = (await worker.recognize(alone)).data.text.trim()
    if (/^(\d{1,3}(,\d{2})*,\d{3}|\d{1,7})(\.\d{2})?$/.test(text)) return findAmount(`₹${text}`)
  }
}

/** Reads a receipt on this device. The image is not sent anywhere. Fails after two minutes or when cancelled. */
export async function readReceipt(image: Blob, today: string, onProgress: (share: number) => void, signal: AbortSignal): Promise<ReceiptDetails> {
  let stop = () => {}
  const stopped = new Promise<never>((_, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), LIMIT)
    signal.addEventListener('abort', () => reject(new Error('cancelled')))
    stop = () => clearTimeout(timer)
  })
  let over = false
  let close = () => {}
  const work = async () => {
    const [{ createWorker, OEM }, canvas] = await Promise.all([import('tesseract.js'), prepare(image)])
    const worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${__OCR_FOLDER__}/worker.min.js`, corePath: __OCR_FOLDER__, langPath: __OCR_FOLDER__, gzip: __OCR_GZIP__, workerBlobURL: false, cacheMethod: 'none',
      logger: (m) => { if (!over && m.status === 'recognizing text') onProgress(m.progress) },
      errorHandler: () => {}, // the promise below fails as well
    })
    close = () => void worker.terminate()
    if (over) return close()
    const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
    const found = parseReceipt(data.text, today)
    const amount = found.amount ?? (await amountAfterSign(worker, canvas, data))
    return amount ? { ...found, amount } : found
  }
  try {
    return (await Promise.race([work(), stopped])) ?? {}
  } finally {
    over = true
    stop()
    close()
  }
}
