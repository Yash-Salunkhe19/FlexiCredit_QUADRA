/**
 * English wording of the Worker App, and the list of every text the app needs.
 * hi.ts and mr.ts must provide the same keys: TypeScript refuses to build if one is missing.
 * Wording only. Figures always arrive as text already formatted from the backend's value.
 */
export const en = {
  common: {
    loading: 'Loading',
    retry: 'Try again',
    errorTitle: 'This could not be loaded',
    offline: 'The FlexiCredit service cannot be reached. Please try again in a moment.',
    serverError: 'Something went wrong on our side. Please try again.',
    notFound: 'Nothing was found here.',
    back: 'Back',
    language: 'Language',
    skip: 'Skip to content',
    menu: 'Main menu',
    pageNotFound: 'Page not found',
    goHome: 'Go to Home',
    englishOnly: 'Available in English only',
  },
  header: { alerts: (n: number) => `Alerts: ${n}` },
  nav: { home: 'Home', income: 'Income', simulator: 'Simulator', insights: 'Insights', profile: 'Profile' },
}

export type Strings = typeof en
