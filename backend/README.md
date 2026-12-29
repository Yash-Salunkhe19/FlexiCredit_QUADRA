# FlexiCredit backend

Shared Financial Intelligence Engine for the FlexiCredit worker app (mobile-first) and lender dashboard
(desktop-first). It estimates what repayment a person with irregular income may be able to sustain, stress-tests
it, and explains the result.

It is **decision support on synthetic data**. It is not a lender, never approves or rejects a loan, and
produces no credit score.

## Architecture

```
app/
  api/v1/     HTTP routes only: validation, demo access, response envelope
  services/   load data, call the engine, save results
  engine/     all financial logic: pure functions, no database or HTTP
  models/     SQLAlchemy tables        schemas/  Pydantic request/response types
  core/       configuration, errors, logging, response envelope
migrations/   Alembic                  tests/    one file per phase
```

Flow: records -> `cleaning` -> `cashflow` -> `income` (P25) -> `affordability` -> `stress` -> `assessment`.
`twin`, `shocks`, `repayment`, `fairness` and `resilience` reuse those same functions, so a figure has one source.
Neither frontend should calculate anything.

Stack: Python 3.12+, FastAPI, PostgreSQL, SQLAlchemy 2, Alembic, Pydantic 2, pandas, NumPy, pytest.

## Setup (Windows PowerShell, from this folder)

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Create a database named `flexicredit` (pgAdmin, or `createdb`), then edit `.env`:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Application database, starting `postgresql+psycopg://`. Percent-encode special characters in the password |
| `TEST_DATABASE_URL` | Any database on a server where the user may create databases. Tests create and drop their own |
| `APP_ENV`, `LOG_LEVEL` | `development`/`test`/`production`; `DEBUG`..`ERROR` |
| `DB_CONNECT_TIMEOUT_SECONDS` | Default 3 |
| `CORS_ORIGINS` | Comma-separated frontend addresses. In production: exact https addresses only |
| `DEMO_ACCESS_TOKEN` | Shared demo passcode, sent as `Authorization: Bearer ...`. When set, everything except `/api/v1/health` needs it. Required in production, where `/docs` is off |

```powershell
alembic upgrade head
python scripts/demo_data.py
uvicorn app.main:create_app --factory --reload
```

Swagger UI: http://127.0.0.1:8000/docs

If installing or importing fails with "filename or extension is too long", the folder path is too deep for
Windows. Move the project somewhere shorter, such as `C:\dev\flexicredit`.

## Tests

```powershell
python scripts/run_tests.py
python scripts/run_tests.py --cov
```

Every test file runs, spread over several processes with a temporary PostgreSQL database each.

## API

Every response is `{"success": bool, "data": ..., "error": {"code", "message", "details"} | null}`.
**Money is a string** (`"4500.00"`) so no precision is lost: format it, do not calculate with it.

Send `X-Demo-Role: lender`, or `X-Demo-Role: worker` with `X-Demo-Worker-Id: ravi`. This is demo scoping,
**not authentication**: anyone can send these headers.

| Area | Endpoints under `/api/v1` |
|---|---|
| Health | `GET /health`, `/health/database` |
| Workers | `GET, POST /workers`; `GET /workers/{id}`, `/{id}/transactions`, `/{id}/financial-profile` |
| Transactions | `POST /transactions/ingest`; `GET /transactions`, `/cleaning-summary`, `/monthly-cash-flow` |
| Income | `GET /income/{id}/analytics`, `/monthly`, `/average`, `/conservative`, `/volatility` |
| Affordability | `GET /affordability/{id}`, `/{id}/resilience`; `POST /affordability/calculate`, `/compare` |
| Stress tests | `POST /stress-tests/run`; `GET /stress-tests/{id}/comparison`, `/{id}/baseline-comparison` |
| Assessments | `POST, GET /assessments`; `GET /assessments/{id}`, `/{id}/explanation?language=en\|hi\|mr` |
| Recommendations | `GET /recommendations/{worker_id}` (from the latest assessment) |
| Digital Twin | `POST /digital-twin/simulate` (saves nothing) |
| Alerts | `GET /alerts/{worker_id}?include_past=true` |
| Repayment | `POST /repayment/options` |
| Fairness | `POST /fairness/check` (lender only) |
| Reported repayments | `GET, POST /repayments`; `GET, PUT, DELETE /repayments/{id}`; `GET /repayments/{id}/evidence`; `POST /repayments/{id}/verify`, `/reject` (lender only) |

**Reported repayments** are what workers say they paid. No calculation reads them. Every one starts as `pending_review`; only a lender can change that, once,
and verifying needs an independent source (`lender_account_statement`, `payment_provider_confirmation` or `recipient_confirmation`), never the receipt.
`POST` and `PUT` take a form with `details` (JSON) and an optional `receipt`: JPG, PNG or WEBP, at most 5 MB, checked by decoding it. Images are kept in PostgreSQL
because Render's disk is wiped at each restart: at most 100 repayments and 25 images per worker, and 300 MB in all. A reference can be used once
per worker unless it was rejected; other likely duplicates are pointed out to the lender. `repayment_events` keeps every change.
Deleting a pending repayment, or resetting the demo profiles, deletes its image and history too.

Role differences: lenders see provenance with descriptions hidden and account numbers masked; workers see only
their own data, without the baseline comparison or record audit list.

Assessment outcomes: `within_capacity`, `conditional`, `outside_capacity`, `no_proposed_emi`, `insufficient_data`.

## Synthetic data

| Id | Pattern |
|---|---|
| `ravi` | Main demo: delivery partner with two platforms and cash |
| `meena` | Stable weekly cab earnings |
| `arjun` | Highly irregular freelancer with a zero-income month |
| `fatima` | Three delivery platforms |
| `suresh` | Cash daily wages, recent income loss and medical expense |
| `kavita` | 24 months with a repeating seasonal peak |
| `imran` | Only 4 months: shows the insufficient-data result |

`python scripts/demo_data.py` adds missing profiles and saves a first assessment for each. With `--reset DATABASE_NAME` it deletes these seven
profiles' records and assessments and creates them again; other workers are not touched, and it refuses when `APP_ENV=production`.

Ravi's twelve earnings come from the proposal. Their **calendar order, platform split, savings (Rs 6,000) and
loan terms (12 months, 24% a year) are illustrative choices** made here; edit `app/services/seed.py` to change them.

## Assumptions

Each is a named constant or documented rule in `app/engine`.

| Topic | Rule |
|---|---|
| P25 | NumPy `method="linear"` over monthly net earnings; at least 6 months, otherwise no figure |
| Net earnings | Earnings minus work costs such as fuel. Household expenses are deducted later |
| Months | Spending but no earnings counts as zero income. No records at all is missing data: reported, left out |
| Essential expenses | Average per observed month |
| Existing EMI | Declared obligations, or the latest month's recorded payments if higher |
| Negative capacity | Maximum EMI shown as 0, with the shortfall reported separately |
| Default scenarios | 100% / 75% / 50% of average income. Ravi uses his own agreed incomes |
| Baseline | Same formula using average income, buffer included, so only the income method differs |
| Digital Twin | `one_month` leaves affordability unchanged; `lasting` recalculates it |
| Alerts, resilience, repayment | Rule tables at the top of `shocks.py`, `resilience.py` and `repayment.py` |

## Limitations

- No real bank, Account Aggregator, bureau or consent integration; the feeds are simulated.
- No real authentication. Do not load personal data.
- P25 describes the past and does not predict income. Resilience weights and alert limits are not calibrated.
- The fairness check covers only the category label. It does not certify the system as unbiased.
- Hindi and Marathi wording needs review by fluent speakers. Notes and short `explanation` strings returned by the
  calculation endpoints are English only; the assessment explanation, alerts and recommendations are translated.
- Identical cash entries on one day are flagged, not removed, because they can be genuine.
- The current month should be uploaded once complete; a partial month looks like a low-earning one.
