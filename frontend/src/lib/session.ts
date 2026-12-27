/** Remembers the selected demo worker and applicant for this browser tab, so a refresh keeps its place. */
const read = (key: string) => sessionStorage.getItem(`flexicredit.${key}`)
const write = (key: string, value: string) => sessionStorage.setItem(`flexicredit.${key}`, value)

export const session = {
  workerId: () => read('workerId'),
  setWorkerId: (id: string) => write('workerId', id),
  applicantId: () => read('applicantId'),
  setApplicantId: (id: string) => write('applicantId', id),
  language: () => read('language'),
  setLanguage: (language: string) => write('language', language),
}
