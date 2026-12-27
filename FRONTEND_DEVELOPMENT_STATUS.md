# Frontend development status

Last updated: 27 December 2026.

| Phase | Scope | Status |
|---|---|---|
| 0–1 | Setup, design system, API layer, entry screen | Complete |
| 2 | Lender layout, Overview, Applicants | Complete |
| 3 | Applicant Profile, Income Intelligence, Affordability, Explainability | Complete |
| 4 | Stress Testing, Digital Twin, Repayment Planner, Fairness Lab | Complete |
| 5 | Gig Worker app in English, Hindi and Marathi | Complete |
| 6 | Both interfaces agree; states, errors and role boundaries | Complete on `feat/phase-6-8-final-validation` |
| 7–8 | Accessibility, screen sizes and performance; demo and deployment readiness | Not started |

Merged into `main`: phase 3 in `a6b4f12` (pull request 1), phase 4 in `64ba801` (pull request 2), phase 5 in `89b3d98` (pull request 3).

## Latest full run

Run on `feat/phase-6-8-final-validation` with all of phase 6 in place.

| Suite | Result |
|---|---|
| Types and production build | Passed |
| Frontend unit tests | 22 passed |
| Browser tests | 119 passed: phases 1–4 (45), phase 5 (50), phase 6 (24) |
| Backend | 195 passed, backend code unchanged |

## Phase 6

No financial logic was added or changed. New browser tests read both interfaces and compare them with each other.

| Area | What is checked |
|---|---|
| Same finances | All seven profiles: monthly earnings, average, P25, essentials, existing and proposed EMI, buffer, maximum EMI, headroom, resilience |
| Stress and repayment | Ravi and Fatima: stress results, every duration, total, interest and due date. The engine's replies to both interfaces are identical |
| Digital Twin | Ravi and Fatima, three what-ifs each: before, after and stress results are identical, and stored records do not change |
| Switching people | Replies held back while the applicant or worker changes: old figures disappear and late replies change nothing |
| Failures | No connection and server errors on 12 screens: a message, and no rupee amount |
| Roles | No applicant list or lender links in the worker app; the backend refuses other people's records |

**Fixed**
- The alert bell looked the same when alerts failed to load as when there were none. It now shows "?" and says so to screen readers.
- An error from "Run new assessment" stayed on screen after switching to another applicant.
- In the worker's simulator chart, a value that could not be calculated was drawn as ₹0. It is now left out.
- The browser tests' own database is removed after each run instead of staying on the server.

**Known limit:** the backend believes the worker id in the request header. Anyone who can reach it can state another id and read that
synthetic profile. Real sign-in is needed before any personal data is used.

## Phase 5

The worker app shows only what the backend returns. React does no financial calculation; it only subtracts two returned
figures to word a difference, using exact integers. The full suites ran after each screen, before the next one was started.

| Screen | What it does | Main endpoints |
|---|---|---|
| Home | Latest month, spending, EMIs, savings, estimate, current alert, one suggestion | `/workers/{id}/financial-profile`, `/income/{id}/analytics`, `/affordability/{id}`, `/alerts/{id}`, `/recommendations/{id}` |
| My income | Monthly trend, sources, statistics, payout delays, explanation, records with filters | `/income/{id}/analytics`, `/transactions`, `/assessments/{id}/explanation` |
| What you could repay | Estimate, how it is worked out, planned EMI, warnings | `/affordability/{id}`, `/assessments/{id}/explanation` |
| What if…? | Lower income, days without work, one-time cost, lower payouts per platform; before and after | `/digital-twin/simulate` |
| Repayment planner | Loan amount, durations, own monthly amount, repayment day, trade-offs | `/repayment/options` |
| Insights | Alerts with severity and reason, suggestions, risks, financial cushion with its rules | `/alerts/{id}`, `/recommendations/{id}`, `/affordability/{id}/resilience` |
| Profile | Details, records available, language, demo notice | `/workers/{id}`, `/transactions/cleaning-summary` |

- The simulator and planner recalculate shortly after a control stops moving. A failed run hides the old figures.
- Texts are in `frontend/src/worker/i18n/`. A unit test checks that all three languages have the same entries and figures.
- `AmountField`, `SliderField` and `PairedBars` gained small options for the worker app; the Lender Dashboard looks the same.

**Languages.** The app's own wording and the backend's alerts, suggestions and assessment messages are in all three languages.
Hindi and Marathi were written for this project and **have not been checked by a professional translator or fluent speaker**; the
Profile screen says so. Shown in English only: the calculation notes in the simulator and planner (labelled as such), and names
and descriptions stored in the records, such as "Payout from …" or city names.

**Access.** The worker app asks only for the profile chosen on the entry screen, and the backend refuses a worker's request for
someone else (tested). This is not authentication: the role and worker id are plain request headers, so anyone who can reach the
backend can claim any id. Use synthetic data only.

**Browser tests now use their own database** (`flexicredit_e2e`, recreated on each run, with its own backend and app ports), so they no
longer add assessments to the demo data. Database changes in the demo: none, and no migrations.

**Test stability.** Some runs failed with timeouts in screens that had not changed. Two connection costs on Windows were removed from the test setup:
`localhost` tries IPv6 first (about 0.2 seconds per connection), and extra database connections each started a new PostgreSQL
process. No screen has timed out in a full run since. The exact cause was not proven: the computer was also busy, and Windows had logged that it had run
out of temporary network ports.

**Checked:** every worker screen at 360, 375, 390, 768, 1366 and 1440 px in all three languages (automated: no sideways scrolling,
single amounts stay on one line, menu buttons at least 44 px), identical rupee figures in all languages (automated), plus
screenshots reviewed on phone and desktop.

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
- The synthetic worker Fatima has extra saved assessments in the demo database from browser runs before phase 5.
- Automated accessibility checks (axe) are planned for phase 7.
- Hindi and Marathi text has not been reviewed by fluent speakers.

## Next

Phase 7: accessibility, screen sizes, performance and visual review.
