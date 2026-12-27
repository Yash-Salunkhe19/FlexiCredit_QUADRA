import { type RefObject, useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * What a full page load would do and a single-page app does not: name the page, start at its top, and
 * move keyboard and screen-reader focus to it. Switching applicant within a section leaves focus on the menu used.
 */
export function usePage(title: string, section: string, main: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation()
  const last = useRef({ pathname, section })
  useEffect(() => { document.title = title ? `${title} · FlexiCredit` : 'FlexiCredit' }, [title])
  useEffect(() => {
    const before = last.current
    last.current = { pathname, section }
    if (before.pathname === pathname) return
    window.scrollTo(0, 0)
    if (before.section !== section || document.activeElement === document.body) main.current?.focus({ preventScroll: true })
  }, [pathname, section, main])
}
