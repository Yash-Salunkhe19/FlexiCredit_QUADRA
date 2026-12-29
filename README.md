# FlexiCredit

Affordability and repayment-stress decision support for people with irregular income: delivery partners, cab drivers,
freelancers and daily-wage earners.

INCURSION 2027 · FZ-4 Financial Inclusion · Team QUADRA

> Prototype on **synthetic data**. FlexiCredit is not a lender. It never approves or rejects a loan, gives no credit score,
> and its results are estimates, not guarantees.

## Problem

Lending checks usually assume a fixed monthly salary. For someone whose income changes every month, an average hides the
weak months, so an EMI that looks affordable can fail when earnings drop, and people without payslips may not be assessed
fairly at all.

FlexiCredit uses a conservative income figure (the 25th percentile of past monthly net earnings), then tests the proposed EMI
against lean and severe months and explains the result.

```
maximum affordable EMI = conservative income − essential expenses − existing EMI − liquidity buffer
```

## Vision and who it is for

Credit that adapts to how people earn: a borrower and a lender look at the same evidence, and both can see how a repayment
holds up in a bad month before anyone commits to it.

- **Workers with irregular income** see what they could realistically repay, and what a slow month would do.
- **Lenders** (banks, NBFCs, microfinance) get an explained, stress-tested estimate instead of a single average.

## Features

**Gig Worker app**, in English, Hindi and Marathi
- Home: latest month, expenses, EMIs, savings and current alerts
- My income: monthly trend, average, careful estimate (P25), sources and records
- What you could repay: the maximum EMI, step by step
- What if…?: a Digital Twin for lower income, days without work and sudden costs
- Repayment planner: durations, instalments and repayment days compared
- Insights: alerts, suggestions and a financial cushion score with its reasons
- My Repayments: report a UPI, bank or cash repayment with an optional receipt, and follow its review

**Lender Dashboard**
- Overview, applicant list and full applicant profile
- Income Intelligence, Affordability Assessment and Stress Testing (normal, lean and severe months)
- Financial Digital Twin and Repayment Planner
- Explainability: saved assessments with data used, reasons, risks and recommendations
- Payment Review: check reported repayments against an independent source, then verify or reject them
- Fairness Lab: does the job label alone change a result?

## Architecture

```
Gig Worker app (mobile first) ─┐
                               ├─ REST /api/v1 ─ FastAPI ─ Financial Intelligence Engine ─ PostgreSQL
Lender Dashboard (desktop) ────┘
```

Both interfaces use one engine. All financial calculations happen in the backend; the frontend only displays them.

### Three kinds of payment information, kept apart

| Kind | Where | Used in calculations? |
|---|---|---|
| Synthetic bank records, in the style of Account Aggregator data | `transactions` | Yes |
| Repayments a worker reports, with or without a receipt: **unverified** | `repayment_submissions`, status `pending_review` | No |
| Reported repayments a reviewer confirmed with evidence that does not come from the worker | Same table, status `verified`, with the source checked | No |

A receipt can be edited, so it never verifies a payment, and the backend has no option to use it for that. The reviewer's name is typed in: without
a sign-in, the demo cannot prove who reviewed something. Reading a receipt (Tesseract.js, on the worker's own device) is optional and can be wrong,
so the worker confirms every detail, and typing them in always works.

**Backend:** Python 3.13, FastAPI, PostgreSQL 19, SQLAlchemy 2, Alembic, Pydantic 2, pandas, NumPy, pytest.
**Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query, Axios, Recharts, Lucide, Vitest, Playwright.

## Folders

```
backend/
  app/api/        HTTP routes            app/engine/    financial logic, no database or HTTP
  app/services/   load, calculate, save  app/models/    tables      app/schemas/   request and response types
  migrations/     Alembic migrations     scripts/       tests, demo data   tests/  one file per phase
frontend/
  src/api/        typed API client       src/lib/       formatting and status wording
  src/components/ shared components      src/lender/    Lender Dashboard      src/worker/   Gig Worker app
  e2e/            browser tests          verify.mjs     runs every frontend check
DEMO_GUIDE.md                    how to present the project, with expected results
DEPLOYMENT_GUIDE.md              free hosting on Vercel, Render and Neon, and what is missing for real use
render.yaml, frontend/vercel.json   hosting settings, without secrets
FRONTEND_DEVELOPMENT_STATUS.md   frontend phases and results
FRONTEND_HANDOVER.md             detailed handover of 27 December 2026
backend/README.md                API list, assumptions and limitations
backend/DEVELOPMENT_STATUS.md    backend phases and results
```

## Installation (Windows PowerShell)

Needs Python 3.13, Node.js 26, PostgreSQL 19 and, for browser tests, Microsoft Edge. Keep the folder path short, for example
`C:\dev\flexicredit`: some Python and npm packages fail in very long paths.

### Get the code

The repository is private, so Git asks you to sign in to GitHub:

```powershell
git clone https://github.com/Yash-Salunkhe19/FlexiCredit_QUADRA.git C:\dev\flexicredit
```

### Database and backend

Create the database once (it asks for your PostgreSQL password):

```powershell
& "C:\Program Files\PostgreSQL\19\bin\createdb.exe" -U postgres flexicredit
```

```powershell
cd C:\dev\flexicredit\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and put your own user and password in `DATABASE_URL` and `TEST_DATABASE_URL`. Git ignores this file: never
commit it. Then create the tables, load the seven synthetic workers with a first assessment each, and start the API:

```powershell
alembic upgrade head
python scripts/demo_data.py
uvicorn app.main:create_app --factory --port 8000
```

API documentation: http://127.0.0.1:8000/docs

### Frontend

In a second terminal:

```powershell
cd C:\dev\flexicredit\frontend
npm ci
npm run dev
```

Open http://localhost:5173. Keep port 5173, which the backend accepts by default. To use another backend address, copy
`.env.example` to `.env` and change `VITE_API_BASE_URL`.

### Settings

| File | Variable | Meaning |
|---|---|---|
| `backend/.env` | `DATABASE_URL` | The application's database. Percent-encode special characters in the password |
| | `TEST_DATABASE_URL` | A server where tests may create and drop their own databases |
| | `CORS_ORIGINS` | Frontend addresses the browser may call from |
| | `APP_ENV`, `LOG_LEVEL`, `DB_CONNECT_TIMEOUT_SECONDS` | See `backend/README.md` |
| | `DEMO_ACCESS_TOKEN` | Shared demo passcode. Required when `APP_ENV=production`, otherwise leave it empty |
| `frontend/.env`, optional | `VITE_API_BASE_URL` | Backend address, `http://127.0.0.1:8000` if not set |
| | `VITE_DEMO_WORKER_ID` | Profile offered first, `ravi` if not set |
| | `VITE_DEMO_ACCESS_GATE` | `true` on a hosted site: ask for the demo passcode first. Never the passcode itself |

## Demo

Open http://localhost:5173, then either type a profile id such as `ravi` for the Worker App (his opens in Hindi) or open the Lender Dashboard.
`DEMO_GUIDE.md` has the full walkthrough, the expected amounts, the seven profiles, and how to reset the data.

### Restoring a database backup

Migrating and seeding recreates the synthetic data, so a backup is only needed for saved assessments. Backups stay outside Git, in
`C:\dev\flexicredit-backups`. Restore into a new, empty database:

```powershell
& "C:\Program Files\PostgreSQL\19\bin\createdb.exe" -U postgres flexicredit_restored
& "C:\Program Files\PostgreSQL\19\bin\pg_restore.exe" -U postgres --no-owner -d flexicredit_restored "C:\dev\flexicredit-backups\flexicredit-synthetic-2026-12-27.dump"
```

## Tests

| What | Where | Command |
|---|---|---|
| Backend, needs `TEST_DATABASE_URL` | `backend` | `python scripts/run_tests.py` |
| Types, unit tests, build, browser and hosted-demo tests, needs `TEST_DATABASE_URL` and Microsoft Edge | `frontend` | `npm run verify` |

`TEST_DATABASE_URL` is read from the environment or `backend/.env`. No test touches the demo database: backend tests create and drop
temporary databases, and browser tests start their own backend (port 8011) and app (port 5183) on a database called
`flexicredit_e2e`, which is created for each run and removed afterwards. Run the two suites one after the other; together they can overload a laptop.

## Development status (29 December 2026)

| Part | Status |
|---|---|
| Backend, all original phases | Complete and merged into `main` |
| Frontend phases 0–4: entry screen and the whole Lender Dashboard | Complete and merged into `main` |
| Frontend phase 5: Gig Worker app in English, Hindi and Marathi | Complete and merged into `main` |
| Frontend phases 6–8: both interfaces agree, accessibility, screen sizes, performance, demo readiness | Complete and merged into `main` |
| Free hosting: Vercel, Render and Neon | The original prototype is **deployed**, behind the demo passcode |
| My Repayments and Payment Review | Complete on `feat/upi-repayment-evidence`. **Not merged and not deployed**: tested on a development computer only, never on the live site |

Latest full run, 29 December 2026, on `feat/upi-repayment-evidence`. No original test was changed, and none failed or was skipped:

| Suite | Original tests | New tests for reported repayments |
|---|---|---|
| Backend | 235 of 235 passed | 76 of 76 passed |
| Frontend unit tests | 26 of 26 passed | 39 of 39 passed |
| Browser tests | 137 of 137 passed, as on the unchanged `main` (`fce8737`) | 14 of 14 passed |
| Hosted-demo browser tests, run locally | 7 of 7 passed | None |

Details: `FRONTEND_DEVELOPMENT_STATUS.md`.

`FRONTEND_HANDOVER.md` describes the project before it moved here and before phase 3 was finished, so its location, Git and test notes are historical.

## Known limitations

- No real authentication. The role headers only select a demo view, and the hosted demo's passcode is shared by everyone, so do not load personal data.
- Reported repayments: the reviewer's identity is self-declared. Text is read from receipts in English only and often misses the amount.
- No live bank, Account Aggregator or credit bureau connection. All feeds are simulated.
- P25 describes past earnings and does not predict income. Resilience weights and alert limits are not calibrated.
- The fairness check covers only the worker-category label and does not certify the system as unbiased.
- Hindi and Marathi text has not been reviewed by fluent speakers. Some calculation notes from the backend are in English only.
- Accessibility was checked with automated rules and the keyboard, not with a real screen reader.
- The original prototype is deployed, but the repayment feature is not. Nothing was tested under load. See `DEPLOYMENT_GUIDE.md`.

## Git workflow

For each phase: check that existing features work, build the next one, run its tests and then the full suites, review the changed files,
commit with a descriptive message, and push. Never commit failing work as a completed phase. Never force-push `main`.

```powershell
git pull --ff-only
git status
git add <reviewed files>
git diff --cached
git commit -m "feat: describe the change"
git push
```
