import type { Strings } from './en'

/** Marathi. Written for this prototype; NOT yet checked by a fluent reviewer. */
export const mr: Strings = {
  common: {
    loading: 'लोड होत आहे',
    retry: 'पुन्हा प्रयत्न करा',
    errorTitle: 'ही माहिती लोड होऊ शकली नाही',
    offline: 'FlexiCredit सेवेशी संपर्क होत नाही. थोड्या वेळाने पुन्हा प्रयत्न करा.',
    serverError: 'आमच्याकडून काहीतरी चूक झाली. पुन्हा प्रयत्न करा.',
    notFound: 'येथे काहीही सापडले नाही.',
    back: 'मागे',
    language: 'भाषा',
    skip: 'थेट माहितीकडे जा',
    menu: 'मुख्य मेनू',
    pageNotFound: 'पान सापडले नाही',
    goHome: 'होमवर जा',
    englishOnly: 'फक्त इंग्रजीत उपलब्ध',
  },
  header: { alerts: (n) => `इशारे: ${n}` },
  nav: { home: 'होम', income: 'कमाई', simulator: 'सिम्युलेटर', insights: 'सूचना', profile: 'प्रोफाइल' },
}
