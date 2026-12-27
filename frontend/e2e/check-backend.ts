export const API = process.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'

export default async function checkBackend() {
  try {
    const reply = await fetch(`${API}/api/v1/workers/ravi`, { headers: { 'X-Demo-Role': 'lender' } })
    if (!reply.ok) throw new Error(`HTTP ${reply.status}`)
  } catch (error) {
    throw new Error(`The seeded FlexiCredit backend is required at ${API} (${error}). See the README.`, { cause: error })
  }
}
