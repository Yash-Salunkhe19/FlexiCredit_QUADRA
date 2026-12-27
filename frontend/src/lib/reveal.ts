import { useRef } from 'react'

/** On narrow screens results sit above or below the form, so bring them into view after a run. */
export function useReveal() {
  const ref = useRef<HTMLDivElement>(null)
  const reveal = () => {
    if (window.matchMedia('(max-width: 1279px)').matches) ref.current?.scrollIntoView({ block: 'start' })
  }
  return { ref, reveal }
}
