# Technical reference

Detail behind the [README](../README.md): how the prototype meets the FZ-4 requirements, its screens, API, data model, settings and Android build. All data is synthetic.

**Contents:** [FZ-4 capabilities](#the-five-mandatory-fz-4-capabilities) · [Screens and routes](#screens-and-routes) · [Design rules](#design-rules) ·
[Conservative income](#conservative-income-and-the-average) · [Feature details](#feature-details) · [API](#api-overview) · [Data model](#data-model) ·
[Settings](#environment-variables) · [Running the tests](#running-the-tests) · [Android](#android-app)

## The five mandatory FZ-4 capabilities

All five are implemented and covered by automated tests.

| # | Capability | What the prototype does | Engine | Tests (`backend/tests/`) |
|---|---|---|---|---|
| 1 | **Multi-source income consolidation** | Combines platform, bank, Account Aggregator-style and cash records. Detects duplicates across feeds; excludes own transfers, loans and failed payments | `cleaning.py`, `cashflow.py` | `test_phase3_cleaning.py` |
| 2 | **Volatility and irregular patterns** | Measures variation, late payouts, dependence on one source, months without income, and seasonality from 24 months of records | `income.py` | `test_phase4_income.py` |
| 3 | **Normal, lean and severe stress testing** | Tests the proposed EMI in three income scenarios and shows the distance from the buffer | `stress.py` | `test_phase6_stress.py` |
| 4 | **Conservative affordability** | Works out the maximum EMI after essential expenses, existing EMIs and a cash buffer. An EMI found in the records but not declared is still counted | `affordability.py` | `test_phase5_affordability.py` |
| 5 | **Explainable assessment** | Gives an outcome, reasons, risks and recommendations that are checked against the numbers | `assessment.py`, `messages.py` | `test_phase7_assessment.py` |

The possible outcomes are *within capacity*, *conditional*, *outside capacity*, *no proposed EMI* and *more data needed*. None is a loan decision.

## Screens and routes

### Worker Application

Mobile first, in English, Hindi and Marathi. It runs in the browser and as an [Android app](#android-app).

| Screen | Route | Purpose |
|---|---|---|
| Home | `/worker` | Latest month, expenses, EMIs, savings, alerts and the maximum EMI |
| Income | `/worker/income` | Monthly trend, average, careful estimate, sources and records |
| Readiness | `/worker/readiness` | How the maximum EMI is worked out, step by step |
| Simulator | `/worker/simulator` | "What if…?" Lower income, days without work, sudden costs |
| Planner | `/worker/planner` | Compare durations, instalments and repayment days |
| Insights | `/worker/insights` | Alerts, suggestions and the resilience score with its reasons |
| My Repayments | `/worker/repayments` | Report a repayment, attach a receipt and follow its review |
| Profile | `/worker/profile` | Profile and language |

### Lender Dashboard

Made for larger screens, in English. Explanations can also be read in Hindi and Marathi.

| Screen | Route | Purpose |
|---|---|---|
| Overview | `/lender` | Summary of all synthetic applicants |
| Applicants, profile | `/lender/applicants`, `/lender/applicants/:id` | Find an applicant and see the full picture |
| Income Intelligence | `/lender/income/:id` | Sources, variation, gaps and how P25 was reached |
| Affordability Assessment | `/lender/affordability/:id` | Maximum EMI, headroom and the average-income comparison |
| Stress Testing | `/lender/stress/:id` | Normal, lean and severe months against the buffer |
| Financial Digital Twin | `/lender/twin/:id` | The same what-if engine the worker uses |
| Repayment Planner | `/lender/repayment/:id` | Durations, interest and due dates compared |
| Explainability | `/lender/explainability/:id` | Saved assessments with data used, reasons, risks and recommendations |
| Payment Review | `/lender/payments` | Check reported repayments against an independent source |
| Fairness Lab | `/lender/fairness` | Does the worker-category label alone change a result? |

## Design rules

- **The engine is isolated.** `backend/app/engine/` has no database or HTTP code, so each calculation can be tested alone.
- **Features reuse the same functions.** The Digital Twin, planner, alerts and fairness check call the engine above. A figure has one source.
- **Money is exact.** Amounts use decimals and travel as text, so no paise are lost. The frontend only displays them.
- **Assessments are snapshots.** A saved result keeps its inputs and engine version, and does not change later.

### Three kinds of payment information, kept apart

| Kind | Stored in | Used in calculations? |
|---|---|---|
| Synthetic financial records | `transactions` | Yes |
| Repayments reported by a worker: **unverified** | `repayment_submissions`, status `pending_review` | No |
| Reported repayments confirmed by a reviewer with independent evidence | Same table, status `verified` | No |

## Conservative income and the average

> **₹8,000 is a maximum EMI, not an income.** It is what the same formula gives when average income replaces conservative income:
> 29,000 − 15,000 − 3,500 − 2,500 = **₹8,000**, which is ₹3,500 more than FlexiCredit's ₹4,500.

To illustrate the difference, we applied each maximum EMI to Ravi's 12 synthetic months:

| New EMI | Months below the ₹2,500 buffer |
|---|---:|
| ₹8,000, from average income | 6 of 12 |
| ₹4,500, from conservative income | 2 of 12 |

This is a worked example on the same months that produced the P25 figure. It is not a measured impact and not a prediction. The ₹8,000 comparison is a
simplified baseline of our own, not any lender's actual method.

## Feature details

| Feature | What it does today | What it is not |
|---|---|---|
| **Financial Digital Twin** | Recalculates income, savings, maximum EMI and stress results for lower income, days without work, reduced payouts or extra costs. Saves nothing | A what-if simulator, not a predictive model |
| **Emergency Shock Detector** | Five rules: income drop, expense spike, payout gap, low savings and negative cash flow, marked as warning or critical | Alerts and nudges appear in the app only: no push messages or SMS |
| **Financial Resilience Score** | 0–100, from savings (40 points), stress results (40) and income stability (20), with the reason for each part. Ravi: 26.4, low | Not a credit score or a probability of default. The weights are our own choices |
| **Adaptive repayment planning** | Compares durations, interest and repayment days, then suggests the shortest option that fits and the day that best follows his earnings | Suggests options only. It never changes an active loan |
| **Plain-language explanations** | English, Hindi and Marathi, from fixed templates. The amounts are identical in each language | Not generated by an AI model, and not yet reviewed by fluent speakers |
| **Fairness check** | Runs the same person through all four worker-category labels. Result: 7 synthetic profiles checked, 0 changed | Tests the category label only. It does not certify the system as unbiased |

**Example.** With 20% lower income and 3 days without work every month, Ravi's income becomes ₹20,523.08, he is ₹1,776.92 short each month, and his maximum
EMI falls to ₹0.

### Repayment reporting and review

1. The worker reports a UPI, bank or cash repayment and may attach a JPG, PNG or WEBP receipt of up to 5 MB.
2. Tesseract.js can read the receipt **on the worker's own device**. The worker checks every detail before sending.
3. The repayment starts as **Unverified – Awaiting Review**.
4. A reviewer verifies it against an independent source (account statement, payment provider or recipient), or rejects it with a reason.
5. Every change is kept in a history. No repayment status changes any financial result.

## API overview

40 endpoints under `/api/v1`. When the backend runs locally, interactive documentation is at http://127.0.0.1:8000/docs. It is switched off in the hosted demo.

| Area | Endpoints |
|---|---|
| Health | `GET /health`, `/health/database` |
| Workers | `GET, POST /workers` · `GET /workers/{id}`, `/workers/{id}/transactions`, `/workers/{id}/financial-profile` |
| Transactions | `POST /transactions/ingest` · `GET /transactions`, `/transactions/cleaning-summary`, `/transactions/monthly-cash-flow` |
| Income | `GET /income/{id}/analytics`, `/monthly`, `/average`, `/conservative`, `/volatility` |
| Affordability | `GET /affordability/{id}`, `/affordability/{id}/resilience` · `POST /affordability/calculate`, `/affordability/compare` |
| Stress tests | `POST /stress-tests/run` · `GET /stress-tests/{id}/comparison`, `/stress-tests/{id}/baseline-comparison` |
| Assessments | `GET, POST /assessments` · `GET /assessments/{id}`, `/assessments/{id}/explanation` |
| Recommendations, alerts | `GET /recommendations/{id}`, `/alerts/{id}` |
| Digital Twin | `POST /digital-twin/simulate` |
| Repayment planning | `POST /repayment/options` |
| Fairness | `POST /fairness/check` (lender only) |
| Reported repayments | `GET, POST /repayments` · `GET, PUT, DELETE /repayments/{id}` · `GET /repayments/{id}/evidence` · `POST /repayments/{id}/verify`, `/reject` (lender only) |

Every JSON response has the same shape:

```json
{ "success": true, "data": { "maximum_affordable_emi": "4500.00" }, "error": null }
```

**Access in the prototype.** The hosted API asks for a shared demo passcode on everything except the basic health check. An `X-Demo-Role` header selects the worker or lender
view, and workers are limited to the chosen profile. This is demo scoping, **not user authentication**. More detail: [backend/README.md](../backend/README.md).

## Data model

13 PostgreSQL tables, created by two Alembic migrations.

| Group | Tables | Holds |
|---|---|---|
| Profile | `workers`, `worker_categories`, `income_sources`, `obligations`, `balance_snapshots`, `stress_scenarios` | Worker, buffer, proposed EMI, sources, existing EMIs, savings and scenario incomes |
| Records | `transactions`, `monthly_summaries` | Records as received, and monthly totals |
| Results | `assessments`, `recommendations` | Saved snapshots with engine version, reasons and suggestions |
| Reported repayments | `repayment_submissions`, `repayment_evidence`, `repayment_events` | Reported details, the receipt image and the review history |

```mermaid
erDiagram
    workers ||--o{ income_sources : "earns from"
    workers ||--o{ transactions : has
    workers ||--o{ obligations : owes
    workers ||--o{ stress_scenarios : "tested with"
    workers ||--o{ assessments : receives
    assessments ||--o{ recommendations : suggests
    workers ||--o{ repayment_submissions : reports
    repayment_submissions ||--o| repayment_evidence : "supported by"
    repayment_submissions ||--o{ repayment_events : "tracked by"
```

The database enforces key rules itself. Workers must be marked as synthetic, amounts must be positive, and a repayment cannot be stored as verified without a
reviewer, a source and a reference.

**Synthetic profiles.** Seven are included: `ravi`, `meena`, `arjun`, `fatima`, `suresh`, `kavita` and `imran`. They cover stable, irregular, seasonal, declining and
insufficient income histories. Their results are in [DEMO_GUIDE.md](DEMO_GUIDE.md#the-seven-synthetic-profiles).

## Environment variables

**Backend**, in `backend/.env` (template: `backend/.env.example`):

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | Yes | Starts with `postgresql+psycopg://`. Percent-encode special characters in the password |
| `TEST_DATABASE_URL` | For tests | A server where the user may create and drop temporary databases |
| `APP_ENV` | No | `development` (default), `test` or `production` |
| `CORS_ORIGINS` | In production | Comma-separated frontend addresses. Production needs exact `https://` addresses, without `*` or a final `/` |
| `DEMO_ACCESS_TOKEN` | In production | Shared demo passcode, at least 16 characters. Leave it empty locally |
| `LOG_LEVEL` | No | `INFO` by default |
| `DB_CONNECT_TIMEOUT_SECONDS` | No | `3` by default |

**Frontend**, in `frontend/.env` for the website or `frontend/.env.android` for Android (templates: `.env.example` and `.env.android.example`):

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Backend address. Must be `https://` for Android |
| `VITE_DEMO_WORKER_ID` | `ravi` | Profile offered first. The Android app opens it directly |
| `VITE_DEMO_ACCESS_GATE` | `false` | `true` asks for the demo passcode first. Must be `true` for Android |

> **Never put the passcode or any other secret in a `VITE_` variable.** These values are built into files that anyone can read.

For the Android app to reach a hosted API, `CORS_ORIGINS` on that API must include `https://localhost` as well as the website's address.

## Running the tests

| Suite | Folder | Command |
|---|---|---|
| Backend | `backend` | `python scripts/run_tests.py` |
| Frontend unit tests | `frontend` | `npm test` |
| Types, unit tests, build, browser and hosted-demo tests | `frontend` | `npm run verify` |
| Android build in a desktop browser | `frontend` | `npm run build:android`, then `npm run e2e:android` |

The backend and browser suites need `TEST_DATABASE_URL`. **No test uses the demo database:** each run creates temporary databases and removes them. Run the large suites one
after the other, because together they can overload a laptop.

Results and their scope are in the [verification report](FINAL_SYSTEM_VERIFICATION_REPORT.md).

## Android app

The Android app packages the Worker Application with Capacitor. After the demo passcode, it opens Ravi's profile directly. The Lender Dashboard is used on the web.

| | |
|---|---|
| Package | `com.quadra.flexicredit`, version 1.0 |
| Android version | 8.0 (API 26) or newer |
| Project folder | `frontend/android` |


**You need** Android Studio with the Android SDK (platform 37) and JDK 21 or newer. The one included in Android Studio works.

**1. Prepare the settings.** The template points to the hosted API and contains no secrets.

```powershell
cd C:\dev\flexicredit\frontend
npm ci
Copy-Item .env.android.example .env.android
```

**2. Build the web files and copy them into the Android project.**

```powershell
npm run build:android
npx cap sync android
```

**3. Build the debug APK.** If Gradle cannot find the SDK, open `frontend/android` once in Android Studio, which creates `local.properties`.

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android
.\gradlew.bat assembleDebug
```

The APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`.

**4. Install it.** Either copy the APK to the phone, open it and allow installation from that source, or use USB debugging:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r app\build\outputs\apk\debug\app-debug.apk
```

**Signed release APK.** In Android Studio, choose **Build → Generate Signed App Bundle or APK → APK**, then your own keystore and the `release` variant. Keep the keystore and its
passwords outside the project, and never commit them. Release and debug builds signed with different keys cannot replace each other, so uninstall one before installing the other.

APK files are not stored in Git.
