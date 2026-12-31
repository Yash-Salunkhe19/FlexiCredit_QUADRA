# FlexiCredit development handover

INCURSION 2027 · Financial Inclusion · FZ-4 · Team QUADRA
Written 27 December 2026. Figures and test results below come from this machine on that date.

> **Historical.** This describes the project before phase 3 was finished. For the current state see the
> [README](../../README.md). The file paths below no longer apply.

## Status in brief

| Area | Status |
|---|---|
| Backend | Complete, 195 of 195 tests pass |
| Frontend phases 0–2 | Complete, 10 of 10 browser tests pass, mobile-layout bug fixed |
| Frontend phase 3 | **On hold. A first draft is already in the code**, 7 of its 8 browser tests pass when run on their own |
| Frontend phases 4–8 | Not started. The worker app is an empty placeholder |

**Phase 3 draft:** the files were written in the same step that was running when the "do not begin Phase 3" instruction
arrived. They were kept, because the instruction was also to preserve existing code. Nothing has been added to them since.
They are marked **[P3 draft]** below and are included in the build now being served.

## 1. Project location

```
C:\Users\User\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\scratch-workspaces\57d6b189-ac2f-4921-824a-442b9dfd6473\6be78612-ae9b-4c22-8244-fe84559cb1a3\scratch-2026-12-27-7f2cd9
```

- `backend/` is the FastAPI service and `frontend/` is the React app. It is not a Git repository, so there is no history to roll back to.
- **Some of the running setup is outside the project**, in a temporary folder that Windows or a cleanup can clear:
  `C:\Users\User\AppData\Local\Temp\claude\s\766233022141\scratchpad`

| Temporary item | Used for | If it disappears |
|---|---|---|
| `fe/node_modules` | Frontend packages. `frontend/node_modules` is only a link (junction) to it | Delete the link, run `npm install` |
| `venv` | Python environment | Recreate from `backend/requirements-dev.txt` |
| `pg/data` | Development database (synthetic data only) | Create a database, migrate and seed again |

This was done because the project path is too long for some Windows libraries. A short path such as `C:\dev\flexicredit` avoids it.
There is no `package-lock.json` yet, so package versions are ranges.

## 2. Folder structure

Generated from disk. Left out: `node_modules`, `dist`, caches and test output.

```
project root/
├── FRONTEND_HANDOVER.md
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── v1/
│   │   │   │   ├── __init__.py
│   │   │   │   ├── affordability.py
│   │   │   │   ├── alerts.py
│   │   │   │   ├── assessments.py
│   │   │   │   ├── digital_twin.py
│   │   │   │   ├── fairness.py
│   │   │   │   ├── health.py
│   │   │   │   ├── income.py
│   │   │   │   ├── repayment.py
│   │   │   │   ├── router.py
│   │   │   │   ├── stress_tests.py
│   │   │   │   ├── transactions.py
│   │   │   │   └── workers.py
│   │   │   ├── __init__.py
│   │   │   └── deps.py
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   ├── config.py
│   │   │   ├── errors.py
│   │   │   ├── logging.py
│   │   │   └── responses.py
│   │   ├── db/
│   │   │   ├── __init__.py
│   │   │   ├── base.py
│   │   │   └── session.py
│   │   ├── engine/
│   │   │   ├── __init__.py
│   │   │   ├── affordability.py
│   │   │   ├── assessment.py
│   │   │   ├── cashflow.py
│   │   │   ├── cleaning.py
│   │   │   ├── fairness.py
│   │   │   ├── income.py
│   │   │   ├── messages.py
│   │   │   ├── money.py
│   │   │   ├── repayment.py
│   │   │   ├── resilience.py
│   │   │   ├── shocks.py
│   │   │   ├── stress.py
│   │   │   ├── translations.py
│   │   │   └── twin.py
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── enums.py
│   │   │   └── tables.py
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── affordability.py
│   │   │   ├── alerts.py
│   │   │   ├── assessments.py
│   │   │   ├── common.py
│   │   │   ├── fairness.py
│   │   │   ├── income.py
│   │   │   ├── repayment.py
│   │   │   ├── stress.py
│   │   │   ├── transactions.py
│   │   │   ├── twin.py
│   │   │   └── workers.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── affordability.py
│   │   │   ├── assessments.py
│   │   │   ├── fairness.py
│   │   │   ├── income.py
│   │   │   ├── records.py
│   │   │   ├── seed.py
│   │   │   ├── stress.py
│   │   │   └── workers.py
│   │   ├── __init__.py
│   │   └── main.py
│   ├── migrations/
│   │   ├── versions/
│   │   │   └── 0001_financial_data_foundation.py
│   │   ├── env.py
│   │   └── script.py.mako
│   ├── scripts/
│   │   └── run_tests.py
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── builders.py
│   │   ├── conftest.py
│   │   ├── test_phase1_foundation.py
│   │   ├── test_phase2_data.py
│   │   ├── test_phase3_cleaning.py
│   │   ├── test_phase4_income.py
│   │   ├── test_phase5_affordability.py
│   │   ├── test_phase6_stress.py
│   │   ├── test_phase7_assessment.py
│   │   ├── test_phase8a_twin.py
│   │   ├── test_phase8b_shocks.py
│   │   ├── test_phase8c_repayment.py
│   │   ├── test_phase8d_fairness.py
│   │   ├── test_phase8e_resilience.py
│   │   └── test_phase8f_languages.py
│   ├── .env.example
│   ├── .gitignore
│   ├── alembic.ini
│   ├── DEVELOPMENT_STATUS.md
│   ├── pyproject.toml
│   ├── README.md
│   ├── requirements-dev.txt
│   └── requirements.txt
└── frontend/
    ├── e2e/
    │   ├── check-backend.ts
    │   ├── helpers.ts
    │   ├── phase1-entry.spec.ts
    │   ├── phase2-applicants.spec.ts
    │   └── phase3-assessment.spec.ts  [P3 draft]
    ├── public/
    │   └── favicon.svg
    ├── src/
    │   ├── api/
    │   │   ├── client.test.ts
    │   │   ├── client.ts
    │   │   ├── hooks.ts
    │   │   ├── schema.d.ts
    │   │   └── types.ts
    │   ├── components/
    │   │   ├── AlertList.tsx
    │   │   ├── charts.tsx
    │   │   ├── FormulaBreakdown.tsx  [P3 draft]
    │   │   ├── Messages.tsx  [P3 draft]
    │   │   ├── ResilienceGauge.tsx  [P3 draft]
    │   │   ├── ui.test.tsx
    │   │   └── ui.tsx
    │   ├── lender/
    │   │   ├── pages/
    │   │   │   ├── Affordability.tsx  [P3 draft]
    │   │   │   ├── ApplicantProfile.tsx  [P3 draft]
    │   │   │   ├── Applicants.tsx
    │   │   │   ├── ChooseApplicant.tsx  [P3 draft]
    │   │   │   ├── Explainability.tsx  [P3 draft]
    │   │   │   ├── IncomeIntelligence.tsx  [P3 draft]
    │   │   │   └── Overview.tsx
    │   │   ├── ApplicantHeader.tsx
    │   │   ├── categories.ts
    │   │   ├── DataQualityCard.tsx  [P3 draft]
    │   │   ├── IncomePanels.tsx  [P3 draft]
    │   │   ├── LenderApp.tsx
    │   │   ├── LenderLayout.tsx
    │   │   ├── nav.ts
    │   │   ├── RunAssessment.tsx  [P3 draft]
    │   │   └── TransactionsCard.tsx  [P3 draft]
    │   ├── lib/
    │   │   ├── format.test.ts
    │   │   ├── format.ts
    │   │   ├── session.ts
    │   │   └── status.ts
    │   ├── test/
    │   │   └── setup.ts
    │   ├── worker/
    │   │   ├── pages/
    │   │   └── WorkerApp.tsx
    │   ├── App.tsx
    │   ├── Entry.tsx
    │   ├── index.css
    │   └── main.tsx
    ├── .env.example
    ├── .gitignore
    ├── index.html
    ├── package.json
    ├── playwright.config.ts
    ├── tsconfig.json
    ├── verify.mjs
    └── vite.config.ts
```

## 3. Features and phases completed

### Backend (all phases)

Foundation; data model and 7 synthetic workers; cleaning; income intelligence (average, P25, volatility, gaps, dependency,
seasons); affordability; stress testing; saved assessments with explanations; Digital Twin; shock alerts; repayment options;
fairness check; resilience indicator; English, Hindi and Marathi explanations. Details: `backend/DEVELOPMENT_STATUS.md`.

### Frontend

| Phase | Scope | Status |
|---|---|---|
| 0 | Backend inspection, API contract, plan | Done |
| 1 | Project setup, design tokens, shared components, typed API layer, entry screen | Done |
| 2 | Lender layout, sidebar, top bar, search, alerts menu, Overview, Applicants (search, filter, sort, empty result), applicant switching, phone menu | Done |
| 3 | Applicant Profile, Income Intelligence, Affordability with EMI comparison, Explainability | **Draft, on hold** |
| 4 | Stress Testing, Digital Twin, repayment planner, Fairness Lab | Not started |
| 5 | Gig Worker app and its translations | Not started |
| 6 | Same results across both interfaces | Not started |
| 7 | Responsive, accessibility and performance pass | Not started |
| 8 | Full demo journey, documentation, final regression | Not started |

**Mobile-layout fix (phase 2):** at 375 px the pages scrolled 280 px sideways, because hidden screen-reader labels escaped the
scrolling tables. The table containers in `charts.tsx` and `Applicants.tsx` now contain them. The browser test that found it passes.

## 4. Files created or modified

Everything in both folders was created during this project; no earlier files existed. Backend files were not changed in the frontend stage.

| Stage | Files under `frontend/` |
|---|---|
| Phase 1 | `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `.env.example`, `.gitignore`, `public/`, `src/main.tsx`, `src/App.tsx`, `src/Entry.tsx`, `src/index.css`, `src/api/*`, `src/lib/*`, `src/components/ui.tsx` and its test, `src/test/setup.ts`, `src/worker/WorkerApp.tsx` (placeholder), `e2e/check-backend.ts`, `e2e/helpers.ts`, `e2e/phase1-entry.spec.ts` |
| Phase 2 | `verify.mjs`, `src/components/charts.tsx`, `src/components/AlertList.tsx`, `src/lender/LenderApp.tsx`, `LenderLayout.tsx`, `ApplicantHeader.tsx`, `nav.ts`, `categories.ts`, `pages/Overview.tsx`, `pages/Applicants.tsx`, `e2e/phase2-applicants.spec.ts`; `package.json` gained the `verify` script |
| Phase 3 draft, new | `src/components/FormulaBreakdown.tsx`, `ResilienceGauge.tsx`, `Messages.tsx`; `src/lender/IncomePanels.tsx`, `TransactionsCard.tsx`, `DataQualityCard.tsx`, `RunAssessment.tsx`; `src/lender/pages/ChooseApplicant.tsx`, `IncomeIntelligence.tsx`, `Affordability.tsx`, `Explainability.tsx`; `e2e/phase3-assessment.spec.ts` |
| Phase 3 draft, changed | `src/lender/LenderApp.tsx` (routes), `src/lender/nav.ts` (menu items), `src/lender/pages/ApplicantProfile.tsx` (full profile), `src/Entry.tsx` (card alignment and headline wrapping) |
| Handover | `FRONTEND_HANDOVER.md` in the project root |

## 5. Running servers

Checked while writing this report. None was stopped.

| Service | Address | Notes |
|---|---|---|
| Frontend | http://localhost:5173 | `vite preview`: serves the last **build**, not live source |
| Lender dashboard | http://localhost:5173/lender | |
| Worker app | http://localhost:5173/worker | Blank placeholder |
| Backend API | http://127.0.0.1:8000/api/v1 | Health check reports OK |
| API documentation | http://127.0.0.1:8000/docs | |
| Project database | 127.0.0.1:55432 | Private PostgreSQL for this project, connected |
| Your installed PostgreSQL | port 5432 | Already on this computer. Not used or changed |

The frontend, backend and project database stop if the computer restarts. To start again after setting up the packages,
Python environment and `backend/.env` as described in `backend/README.md`, run each server in its own terminal:

```powershell
# in backend
uvicorn app.main:create_app --factory --port 8000
```

```powershell
# in frontend
npm run dev
```

The frontend must stay on port 5173: that is the address the backend accepts by default.

## 6. Backend APIs integrated

All paths start with `/api/v1`. The lender side sends `X-Demo-Role: lender`; the worker side sends `X-Demo-Role: worker` and
`X-Demo-Worker-Id`. **These headers are demo scoping, not authentication.** Amounts are shown as returned; React does not
recalculate them (it only converts them to positions when drawing charts).

| Endpoint | Used by | Phase |
|---|---|---|
| `GET /workers/{id}` | Entry check, sidebar, applicant header | 1, 2 |
| `GET /workers` | Overview, Applicants, applicant switcher | 2 |
| `GET /assessments?worker_id` | Overview, Applicants, header; report history | 2, 3 draft |
| `GET /income/{id}/average` | Applicants (months of history) | 2 |
| `GET /alerts/{id}` | Top-bar alerts; profile | 2, 3 draft |
| `GET /income/{id}/analytics` | Profile, Income Intelligence | 3 draft |
| `GET /affordability/{id}`, `/{id}/resilience` | Profile, Affordability | 3 draft |
| `POST /affordability/compare` | EMI comparison | 3 draft |
| `GET /transactions`, `/transactions/cleaning-summary`, `/transactions/monthly-cash-flow` | Profile | 3 draft |
| `GET /stress-tests/{id}/comparison`, `/{id}/baseline-comparison` | Affordability | 3 draft |
| `POST /assessments`, `GET /assessments/{id}`, `/{id}/explanation` | Run assessment, Explainability | 3 draft |

Request code is ready but no screen uses it yet: `GET /workers/{id}/financial-profile`, `POST /stress-tests/run`,
`POST /digital-twin/simulate`, `POST /repayment/options`, `POST /fairness/check`.
Not wired: `GET /recommendations/{worker_id}`, needed for worker insights.

## 7. Tests and results

| Suite | Result |
|---|---|
| Backend (13 files) | **195 passed**, 0 failed |
| TypeScript check | Passed |
| Frontend unit tests | **18 passed**, 0 failed |
| Production build | Passed |
| Browser, phase 1 (5) and phase 2 (5) | **10 passed**, 0 failed |
| Browser, phase 3 draft, on its own | **7 passed, 1 failed** |
| Browser, all phases together | 16 passed, 2 failed. **The full suite is therefore not green** |

The two failures, both in the phase 3 draft:

1. **`explainability report, language and history` fails every time.** The page itself loads and shows the report. The test cannot
   find the "Report" menu by its exact label, probably because the label wraps the menu and so includes its options. Not yet confirmed.
   The steps after that line (running an assessment, Hindi, Marathi) have therefore not been tested in the browser.
2. **`every profile shows exactly what the engine returned` failed once in the full run and passed on its own.** Figures were still
   loading after 5 seconds while three tests ran at once. The profile sends about ten requests together, so this may also be
   real slowness and should be measured.

Ravi's figures, checked in the browser against the agreed values: average ₹29,000, P25 ₹25,500, essentials ₹15,000,
existing EMI ₹3,500, buffer ₹2,500, maximum EMI ₹4,500, proposed EMI ₹3,800, headroom ₹700. The stress results
(normal +₹4,200, lean −₹2,800, severe −₹10,300) are covered by backend tests; their own screen is phase 4.

Looked at by eye: Entry, Overview, Applicants and the four phase 3 pages at 1440 px; Overview and Applicants at 375 px.
Not yet checked: 1366 px and tablet widths, phase 3 pages on a phone, automated accessibility (axe), load speed.

Run the frontend checks, with the backend running, from `frontend`:

```powershell
npm run verify
```

Run the backend tests from `backend` (needs `TEST_DATABASE_URL`):

```powershell
python scripts/run_tests.py
```

## 8. Known issues and pending work

**To fix in phase 3**
- The two test failures above.
- The applicant profile's right column is much longer than the left, leaving empty space; "Affordability Assessment" wraps in the sidebar.
- On a phone, tables scroll sideways, so Maximum EMI and Outcome start out of view.

**Gaps**
- Worker app, Stress Testing, Digital Twin, repayment planner and Fairness Lab screens do not exist yet. Stress, Twin and Fairness are not in the menu until they work.
- `FRONTEND_DEVELOPMENT_STATUS.md` and a frontend README, both required, are not written yet.

**Backend limits that affect the frontend** (none blocks progress)
- No single endpoint for recent assessments across applicants, and the worker list has no history length. The frontend makes one call per applicant, which suits 7 applicants but not hundreds.
- Short explanations from the calculation endpoints are English only. Assessment explanations, alerts and recommendations are translated.
- The Digital Twin models income decreases, not increases.

**Prototype limits**
- No real authentication. Use synthetic data only.
- Hindi and Marathi wording has not been reviewed by fluent speakers.
- Results are estimates for decision support, never approvals, guarantees or default predictions. The fairness check does not certify the system as unbiased.

## 9. Next development steps

Phase 3 resumes only after this handover is accepted. Run the full regression before and after every phase.

1. **Finish phase 3.** Confirm and fix the Explainability label problem; measure profile loading and fix the cause; tidy the profile layout and sidebar label; check 1366 px, tablet and phone. Exit: every test passes in one full run.
2. Write `FRONTEND_DEVELOPMENT_STATUS.md` and keep it updated each phase.
3. **Phase 4.** Stress Testing with working controls; Digital Twin (income change, days without work, unexpected expense, platform payout cuts, before and after); repayment planner; Fairness Lab across the four worker categories. Add each to the menu.
4. **Phase 5.** Worker app: Home, Income, Simulator, Insights, Profile, plus Repayment Readiness and Planner, with English, Hindi and Marathi text in one reviewable file. Add the recommendations request.
5. **Phase 6.** Browser tests that both interfaces show the same figures for the same person, and that worker access stays limited to their own data.
6. **Phase 7.** Widths 360, 768, 1366 and 1440 px; keyboard use; automated accessibility checks; load speed.
7. **Phase 8.** Ravi's 16-step journey as one browser test; frontend README; `package-lock.json`; replace the `node_modules` link with a normal install; final frontend and backend regression.

## 10. Approved UI references and requirements

**The three Dribbble screenshots were not received, only written descriptions.** The design follows those descriptions; attach the
images to have it compared with them.

| Reference | Applied to |
|---|---|
| Banking dashboard by Shakuro: white, fixed left sidebar, compact figures, central charts, right-hand panels | Lender layout |
| Orbix Studio: several analytics columns, donut, line and gauge charts | Assessment and analytics pages |
| Personal Finance Mobile App: rounded cards, large figures, bottom navigation | Worker app |

| Colour | Hex | Colour | Hex |
|---|---|---|---|
| Navy | `#102B46` | Amber | `#E5A044` |
| Teal | `#176B58` | Risk red | `#D95D59` |
| Mint | `#E8F1ED` | Text | `#172B3A` |
| Background | `#F4F6F8` | Secondary text | `#718096` |

Two adjustments were made for readability, open to your approval: small secondary text uses the darker `#586A7E`, because
`#718096` is too faint at small sizes; and charts use `#0B8063`, a slightly stronger teal, with `#5B8DEF`, `#C2703D` and `#8A63B8`,
a set checked for colour-blind separation.

**Look:** minimal and premium; no heavy gradients, glass effects or excess animation. Indian currency format (₹25,500).
Status is always colour plus icon and words: green, amber, red.

**Lender dashboard (desktop first):** sidebar with Overview, Applicants, Income Intelligence, Affordability Assessment, Stress Testing,
Financial Digital Twin, Explainability and Fairness Lab; top bar with search, alerts and a demo profile label. Usable at 1440 and
1366 px, tablet and phone, with a collapsing sidebar.

**Worker app (mobile first, from 360 px):** bottom navigation with Home, Income, Simulator, Insights and Profile. English, Hindi and
Marathi show the same numbers.

**Rules that apply everywhere**
- The backend is the only source of financial results: no calculations, sample data or Ravi's values in React.
- API errors are shown, never hidden or replaced by success messages.
- Never say approved, rejected or guaranteed. A negative stress result is a shortfall against the buffer, not a default.
- No invented figures such as approval or default rates; no claim of certified fairness, reviewed translations or real sign-in.
- Good contrast, keyboard access, labels and visible focus.
- Tests are never deleted to hide a failure, and backend logic is never changed to suit a wrong screen.

**Stack:** React, TypeScript, Tailwind CSS, React Router, Recharts, Axios, Lucide icons, `VITE_API_BASE_URL`.
