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

## Architecture

```
Gig Worker app (mobile first) ─┐
                               ├─ REST /api/v1 ─ FastAPI ─ Financial Intelligence Engine ─ PostgreSQL
Lender Dashboard (desktop) ────┘
```

Both interfaces use one engine. All financial calculations happen in the backend; the frontend only displays them.

**Backend:** Python 3.13, FastAPI, PostgreSQL 19, SQLAlchemy 2, Alembic, Pydantic 2, pandas, NumPy, pytest.
**Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query, Axios, Recharts, Lucide, Vitest, Playwright.

## Folders

```
backend/
  app/api/        HTTP routes            app/engine/    financial logic, no database or HTTP
  app/services/   load, calculate, save  app/models/    tables      app/schemas/   request and response types
  migrations/     Alembic migrations     scripts/       test runner      tests/    one file per phase
frontend/
  src/api/        typed API client       src/lib/       formatting and status wording
  src/components/ shared components      src/lender/    Lender Dashboard      src/worker/   Gig Worker app
  e2e/            browser tests          verify.mjs     runs every frontend check
FRONTEND_DEVELOPMENT_STATUS.md   frontend phases and results
FRONTEND_HANDOVER.md             detailed handover of 27 December 2026
backend/README.md                API list, assumptions and limitations
backend/DEVELOPMENT_STATUS.md    backend phases and results
```

## Installation (Windows PowerShell)

Needs Python 3.13, Node.js 26, PostgreSQL 19 and, for browser tests, Microsoft Edge. Keep the folder path short, for example
`C:\dev\flexicredit`: some Python and npm packages fail in very long paths.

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
commit it. Then create the tables, load the seven synthetic workers and start the API:

```powershell
alembic upgrade head
python -m app.services.seed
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
| Types, unit tests, build and browser tests, needs `TEST_DATABASE_URL` and Microsoft Edge | `frontend` | `npm run verify` |

`TEST_DATABASE_URL` is read from the environment or `backend/.env`. No test touches the demo database: backend tests create and drop
temporary databases, and browser tests start their own backend (port 8011) and app (port 5183) on a database called
`flexicredit_e2e`, which is created for each run and removed afterwards. Run the two suites one after the other; together they can overload a laptop.

## Development status (27 December 2026)

| Part | Status |
|---|---|
| Backend, all phases | Complete, 195 of 195 tests pass |
| Frontend phases 0–4: entry screen and the whole Lender Dashboard | Complete and merged into `main` |
| Frontend phase 5: Gig Worker app in English, Hindi and Marathi | Complete and merged into `main` |
| Frontend phase 6: both interfaces show the same results | Complete on `feat/phase-6-8-final-validation`. 22 unit tests and 119 browser tests pass |
| Frontend phases 7–8: accessibility, performance and demo readiness | Not started |

Details: `FRONTEND_DEVELOPMENT_STATUS.md`.

`FRONTEND_HANDOVER.md` describes the project before it moved here and before phase 3 was finished, so its location, Git and test notes are historical.

## Known limitations

- No real authentication. The role headers only select a demo view, so do not load personal data.
- No live bank, Account Aggregator or credit bureau connection. All feeds are simulated.
- P25 describes past earnings and does not predict income. Resilience weights and alert limits are not calibrated.
- The fairness check covers only the worker-category label and does not certify the system as unbiased.
- Hindi and Marathi text has not been reviewed by fluent speakers. Some calculation notes from the backend are in English only.
- Not tested for load or deployment.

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
