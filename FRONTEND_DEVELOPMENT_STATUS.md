# Frontend development status

Last updated: 27 December 2026.

| Phase | Scope | Status |
|---|---|---|
| 0–1 | Setup, design system, API layer, entry screen | Complete |
| 2 | Lender layout, Overview, Applicants | Complete |
| 3 | Applicant Profile, Income Intelligence, Affordability, Explainability | Complete |
| 4 | Stress Testing, Digital Twin, repayment planner, Fairness Lab | Not started |
| 5 | Gig Worker app in English, Hindi and Marathi | Not started |
| 6–8 | Cross-interface checks, accessibility and performance, full demo journey | Not started |

## Latest full run

| Suite | Result |
|---|---|
| Types and production build | Passed |
| Frontend unit tests | 18 passed |
| Browser tests | 23 passed, twice in a row: phase 1 (5), phase 2 (5), phase 3 (13) |
| Backend | 195 passed, backend code unchanged |

## Phase 3

**Fixed**
- Explainability test: it searched for the "Report" menu by a label that also contains the menu's options, so it never matched.
  The screen was correct; the test now finds the menu by its role and name.
- Slow profile: every figure waited for the worker record first. They now load together, which cut one page load from about
  3.0 to 1.6 seconds. A new test guards this.
- Layout: balanced profile columns, sidebar label on one line, amounts no longer wrap, card buttons stay beside their titles.
- Phones: the three main tables fit without sideways scrolling, with the hidden details shown under the first column. The
  affordability result comes before its breakdown on phones and tablets.

**Checked:** no sideways page scrolling at 360, 768 and 1366 px on all four screens (automated), plus screenshots reviewed at each size.

**Test settings changed:** a check may now wait 15 seconds (was 5) and a test 60 (was 30). Three pages loading at once can take
about 7 seconds, because the backend recalculates every figure for each request.

## Remaining issues

- The backend slows when several people load profiles at once. Reusing calculated records there would fix it; not done, as it is a backend change.
- Each browser run saves one real assessment for the synthetic worker Fatima in the development database.
- Automated accessibility checks (axe) are planned for phase 7.
- Hindi and Marathi text has not been reviewed by fluent speakers.

## Next

Phase 4: Stress Testing, Digital Twin, repayment planner and Fairness Lab.
