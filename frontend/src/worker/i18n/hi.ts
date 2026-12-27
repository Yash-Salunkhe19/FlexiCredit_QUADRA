import type { Strings } from './en'

/** Hindi. Written for this prototype; NOT yet checked by a fluent reviewer. */
export const hi: Strings = {
  common: {
    loading: 'लोड हो रहा है',
    retry: 'फिर कोशिश करें',
    errorTitle: 'यह जानकारी लोड नहीं हो सकी',
    offline: 'FlexiCredit सेवा से संपर्क नहीं हो पा रहा है। थोड़ी देर में फिर कोशिश करें।',
    serverError: 'हमारी तरफ़ से कुछ गड़बड़ हुई। फिर कोशिश करें।',
    notFound: 'यहाँ कुछ नहीं मिला।',
    back: 'वापस',
    language: 'भाषा',
    skip: 'सीधे जानकारी पर जाएँ',
    menu: 'मुख्य मेनू',
    pageNotFound: 'पेज नहीं मिला',
    goHome: 'होम पर जाएँ',
    englishOnly: 'सिर्फ़ अंग्रेज़ी में उपलब्ध',
  },
  header: { alerts: (n) => `चेतावनियाँ: ${n}` },
  nav: { home: 'होम', income: 'कमाई', simulator: 'सिम्युलेटर', insights: 'सुझाव', profile: 'प्रोफ़ाइल' },
}
