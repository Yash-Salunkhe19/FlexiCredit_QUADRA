# Frontend development status

> **Historical, 29 December 2026.** Repayment reporting has since been merged and deployed. For the current state see the [README](../../README.md) and the
> [verification report](../FINAL_SYSTEM_VERIFICATION_REPORT.md).

Last updated: 29 December 2026.

| Phase | Scope | Status |
|---|---|---|
| 0–1 | Setup, design system, API layer, entry screen | Complete |
| 2 | Lender layout, Overview, Applicants | Complete |
| 3 | Applicant Profile, Income Intelligence, Affordability, Explainability | Complete |
| 4 | Stress Testing, Digital Twin, Repayment Planner, Fairness Lab | Complete |
| 5 | Gig Worker app in English, Hindi and Marathi | Complete |
| 6 | Both interfaces agree; states, errors and role boundaries | Complete |
| 7 | Accessibility, screen sizes, performance, visual review | Complete |
| 8 | Demo and deployment readiness | Complete |

Merged into `main`: phase 3 in `a6b4f12` (pull request 1), phase 4 in `64ba801` (pull request 2), phase 5 in `89b3d98` (pull request 3), phases 6–8 in `740f161` (pull request 4).

## Reported repayments (branch `feat/upi-repayment-evidence`)

29 December 2026. **Not merged, not deployed and not tested on the live site.** My Repayments in the Worker App, with optional reading of receipts, and Payment
Review in the Lender Dashboard. Original tests: 26 unit, 137 browser and 7 hosted-demo tests pass. New tests: 39 unit and 14 browser tests pass.

## Latest full run before that

Run on `feat/phase-6-8-final-validation` with all of phase 8 in place. The merged `main` (`740f161`) has identical files.

| Suite | Result |
|---|---|
| Types and production build | Passed |
| Frontend unit tests | 22 passed |
| Browser tests | 137 passed: phases 1–4 (45), phase 5 (50), phase 6 (24), phase 7 (16), phase 8 (2) |
| Backend | 203 passed: the 195 existing tests and 8 for the new demo data command |

## Hosting preparation

Branch `feat/vercel-deployment-preparation`, 27 December 2026. Deployed since then. A demo-access screen asks for the shared passcode when `VITE_DEMO_ACCESS_GATE=true` or
when the backend refuses a request. The passcode is kept for the browser tab only, and "Leave demo" removes it. Without these settings, nothing changes locally.

All 137 browser tests and 22 unit tests above still pass, plus 4 unit tests and 7 browser tests against a backend in production mode (`npm run e2e:access`, part of
`npm run verify`). See `DEPLOYMENT_GUIDE.md`.

## Phase 8

- **Full journey.** One browser test follows the demonstration from the entry screen through the Worker App, three languages and the
  Lender Dashboard, and checks Ravi's agreed amounts. A second test changes the backend's reply and shows that the screens follow it, so
  the amounts are not written into the application.
- **Demo data.** `backend/scripts/demo_data.py` adds missing profiles, or resets the seven synthetic ones when the database is named. It never touches
  other workers and refuses to run in production. No calculation, endpoint or table changed.
- **Charts.** The monthly charts described only their title to screen readers. They now include the amounts.
- **Guides.** `DEMO_GUIDE.md` and `DEPLOYMENT_GUIDE.md` are new, and the README is complete. The deployment came later.

## Phase 7

**Accessibility.** axe (WCAG 2.2 A and AA rules and best practices) finds no problems on the entry screen, 12 lender screens and all 7
worker screens in 3 languages, at 375 and 1366 px, nor in the open menu, alerts and a form error. Automated rules find only
some problems, so the keyboard was tested as well. Fixed:
- Pages all had the same title, and focus was lost after following a link. Each page now has a title, and focus moves to its content.
- In the phone menu, the keyboard could reach the page behind it. It is now a native modal that returns focus when closed.
- Escape now returns focus from the alerts to the bell. Sliders announce their unit.
- One label on the worker's Home had slightly too little contrast, and the entry screen's notice was outside every landmark.

**Screen sizes.** All 12 entry and lender screens are now tested at 360, 375, 390, 768, 1366 and 1440 px, as the worker screens already
were. Fixed: the Applicants table scrolled sideways at 768 px, and the report's stress table did at 360 px.

**Performance**, measured on the development laptop with the production build (median of 5 to 7 runs):

| Action | Time |
|---|---|
| Entry screen | 0.4 s |
| Any lender or worker screen, first load with an empty cache | 1.1 to 1.3 s |
| Opening the Worker App from the entry screen | 0.6 s, was 1.0 s |
| Opening the Lender Dashboard from the entry screen | 0.3 s, was 0.4 s |
| Switching applicant on Affordability | 0.3 s |

- The entry screen now fetches both apps in the background, and requests that are no longer needed are cancelled.
- No screen asks for the same data twice (tested). The backend was not changed.
- Straight after a full test run, a few loads took 7 to 24 seconds. The backend log then shows even a request that does no work taking 17
  seconds, which points to the whole computer being short of memory. In 150 later loads the slowest took 1.6 seconds. Let the
  laptop settle for a few minutes between running the tests and giving a demo.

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
- Some profiles, mainly Fatima, have extra saved assessments in the demo database from browser runs before phase 5. The reset command clears them.
- Accessibility was checked with axe and the keyboard, not with a real screen reader or by people with disabilities.
- Hindi and Marathi text has not been reviewed by fluent speakers.

## Next

All planned phases are complete. What real use would need is listed in `DEPLOYMENT_GUIDE.md`.
