import { useSyncExternalStore } from 'react'

/**
 * The shared demo passcode of a hosted demonstration. Kept for this browser tab only, and checked by the backend on
 * every request. It is not a personal sign-in. Without VITE_DEMO_ACCESS_GATE (as on a developer's computer) nothing is
 * asked up front, but a backend that wants a passcode still brings up the access screen.
 */
export const GATED = import.meta.env.VITE_DEMO_ACCESS_GATE === 'true'
const KEY = 'flexicredit.passcode'
type State = 'open' | 'locked' | 'refused'

const listeners = new Set<() => void>()
const passcode = () => sessionStorage.getItem(KEY)
let state: State = GATED && !passcode() ? 'locked' : 'open'
function change(next: State) {
  state = next
  for (const tell of listeners) tell()
}

export const access = {
  passcode,
  accept(code: string) {
    sessionStorage.setItem(KEY, code)
    change('open')
  },
  /** The backend refused `used`. A late refusal of an older passcode must not lock out a newer one. */
  refuse(used: string | null) {
    if (used !== passcode()) return
    sessionStorage.removeItem(KEY)
    change(used ? 'refused' : 'locked')
  },
  /** Forgets the passcode and everything else remembered for this tab. */
  leave() {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith('flexicredit.')) sessionStorage.removeItem(key)
    change('locked')
  },
}

export const useAccess = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell)
    return () => listeners.delete(tell)
  }, () => state)
