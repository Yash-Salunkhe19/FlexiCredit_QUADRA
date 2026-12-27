# Frontend development status

Last updated: 27 December 2026.

| Phase | Scope | Status |
|---|---|---|
| 0–1 | Setup, design system, API layer, entry screen | Complete |
| 2 | Lender layout, Overview, Applicants | Complete |
| 3 | Applicant Profile, Income Intelligence, Affordability, Explainability | Complete |
| 4 | Stress Testing, Digital Twin, Repayment Planner, Fairness Lab | Complete |
| 5 | Gig Worker app in English, Hindi and Marathi | Not started |
| 6–8 | Cross-interface checks, accessibility and performance, full demo journey | Not started |

Phases 3 and 4 are merged into `main`: phase 3 in `a6b4f12` (pull request 1), phase 4 in `64ba801` (pull request 2).

## Latest full run

Run on `main` at `64ba801`, after the phase 4 merge.

| Suite | Result |
|---|---|
| Types and production build | Passed |
| Frontend unit tests | 20 passed |
| Browser tests | 45 passed: phase 1 (5), phase 2 (5), phase 3 (14), phase 4 (21) |
| Backend | 195 passed, backend code unchanged |

## Phase 4

All figures come from the existing backend endpoints; React does no financial calculation. The full suites ran before the phase and
after each feature.

| Screen | What it does | Endpoint |
|---|---|---|
| Stress Testing | Normal, lean and severe months, with editable incomes and EMI | `/stress-tests/run` |
| Financial Digital Twin | Income decrease, days without work, one-off and monthly expenses, lower payouts per source; now against simulated | `/digital-twin/simulate` |
| Repayment Planner | Durations, monthly amounts and due dates compared, with trade-offs | `/repayment/options` |
| Fairness Lab | Each profile assessed under four category labels | `/fairness/check` |

- A failed run hides the old figures, so they cannot be mistaken for new ones.
- Repayment Planner is an extra menu item: the original list of eight had no place for it.
- The Fairness Lab shows the backend's limitation text. One test alters a reply to prove that a difference would be displayed.
- Fixed from phase 3: an unknown applicant could show the same error several times, depending on which request failed first.

**Checked:** no sideways page or table scrolling at 360, 768, 1366 and 1440 px on all four screens (automated), plus screenshots
reviewed on phone and desktop, and on tablet for the Repayment Planner and Fairness Lab.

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
- The Digital Twin simulates decreases only, because the backend has no income-increase input.
- Calculation explanations from the backend are in English only.
- Each browser run saves one real assessment for the synthetic worker Fatima in the development database.
- Automated accessibility checks (axe) are planned for phase 7.
- Hindi and Marathi text has not been reviewed by fluent speakers.

## Next

Phase 5: the Gig Worker app. Not started; waiting for approval.
