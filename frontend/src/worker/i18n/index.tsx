import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import type { Language } from '@/api/types'
import { session } from '@/lib/session'
import { en, type Strings } from './en'
import { hi } from './hi'
import { mr } from './mr'

/** Each language is named in itself, so a reader can always find their own. */
export const LANGUAGES: { code: Language; name: string; short: string }[] = [
  { code: 'en', name: 'English', short: 'EN' },
  { code: 'hi', name: 'हिन्दी', short: 'हिं' },
  { code: 'mr', name: 'मराठी', short: 'म' },
]
export const STRINGS: Record<Language, Strings> = { en, hi, mr }
const LOCALES: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' }

type I18n = { t: Strings; language: Language; locale: string; setLanguage: (l: Language) => void }
const Context = createContext<I18n | null>(null)

export function useI18n(): I18n {
  const value = useContext(Context)
  if (!value) throw new Error('useI18n must be used inside LanguageProvider')
  return value
}

const isLanguage = (value: string | null): value is Language => value != null && value in STRINGS

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, set] = useState<Language>(() => { const saved = session.language(); return isLanguage(saved) ? saved : 'en' })
  useEffect(() => {
    document.documentElement.lang = language
    return () => { document.documentElement.lang = 'en' }
  }, [language])
  const setLanguage = (l: Language) => { session.setLanguage(l); set(l) }
  return <Context value={{ t: STRINGS[language], language, locale: LOCALES[language], setLanguage }}>{children}</Context>
}
