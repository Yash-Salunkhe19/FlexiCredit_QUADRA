# FlexiCredit

**Credit that adapts to how people earn.**

FlexiCredit is an income-volatility-aware financial intelligence and affordability assessment platform for gig workers. It turns
irregular earnings into a careful, stress-tested and fully explained estimate of what a person can repay, and shows the same evidence
to the worker and the lender.

| | |
|---|---|
| **Team** | QUADRA |
| **College** | Vishwakarma Institute of Technology, Pune |
| **Event** | INCURSION 2027 |
| **Problem statement** | FZ-4 — Financial Inclusion |
| **Stage** | Working prototype on synthetic data |
| **Live demo** | [flexi-credit-quadra.vercel.app](https://flexi-credit-quadra.vercel.app) (needs the demo passcode, see [Live demo](#15-live-demo)) |

> **Decision support, not a lender.** FlexiCredit never approves or rejects a loan and gives no credit score. Its results are estimates, not
> guarantees. All assessment data is synthetic.

**Contents:**
[1. Problem and solution](#1-problem-and-solution) ·
[2. Key differentiators](#2-key-differentiators) ·
[3. Two applications](#3-two-applications-one-engine) ·
[4. Architecture](#4-system-architecture-and-data-flow) ·
[5. FZ-4 capabilities](#5-the-five-mandatory-fz-4-capabilities) ·
[6. Calculation method](#6-financial-calculation-methodology) ·
[7. Advanced features](#7-advanced-features) ·
[8. Technology](#8-technology-stack) ·
[9. API](#9-backend-api-overview) ·
[10. Data model](#10-database-and-data-model) ·
[11. Local setup](#11-local-development) ·
[12. Settings](#12-environment-variables) ·
[13. Tests](#13-testing) ·
[14. Android](#14-android-app) ·
[15. Live demo](#15-live-demo) ·
[16. Limitations and roadmap](#16-current-limitations-and-roadmap)

## 1. Problem and solution

**The problem.** Affordability checks usually assume a fixed monthly salary. Delivery partners, cab drivers, freelancers and daily-wage earners
are paid by several platforms, on different days, in amounts that change every month. An average hides their weak months, so an EMI that looks
affordable can fail when earnings drop. People without payslips may not be assessed fairly at all.

**The solution.** FlexiCredit:

1. **Combines** earnings from several sources and removes entries that are not income.
2. **Measures** how much the income varies, and uses a conservative figure instead of the average.
3. **Protects** essential expenses, existing EMIs and a cash buffer before any new repayment is considered.
4. **Tests** the proposed EMI in a normal, a lean and a severe month.
5. **Explains** every result in plain language, in English, Hindi and Marathi.

## 2. Key differentiators

| Differentiator | How it works in the prototype |
|---|---|
| **Built for irregular income** | Uses the 25th percentile of monthly net income (P25), not an average or a payslip |
| **Tested against bad months** | Every assessment includes normal, lean and severe months |
| **Transparent by design** | A deterministic, rule-based engine. Each figure can be traced to a formula, and each outcome comes with reasons |
| **One source of truth** | Worker and lender see figures from the same engine. Neither interface calculates its own |
| **Says "I don't know"** | With fewer than six usable months, it asks for more data instead of guessing |
| **Useful before borrowing** | The worker can try a slow month or a sudden cost before taking on an EMI |
| **Honest about evidence** | A payment screenshot never counts as proof. A reviewer must name an independent source |

The financial engine is **not** an AI/ML credit-prediction model. The only machine-learning component is the bundled, third-party Tesseract.js, which
reads text from receipt images and plays no part in any assessment.

## 3. Two applications, one engine

### Worker Application

Mobile first, in English, Hindi and Marathi. It runs in the browser and as an [Android app](#14-android-app).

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

## 4. System architecture and data flow

```mermaid
flowchart LR
    W["Worker Application<br/>web and Android"] -->|HTTPS, JSON| API
    L["Lender Dashboard<br/>web"] -->|HTTPS, JSON| API
    subgraph Backend["FastAPI backend"]
        API["API layer<br/>validation, demo access"] --> S["Services<br/>load, calculate, save"]
        S --> E["Financial Intelligence Engine<br/>pure functions"]
    end
    S <--> DB[("PostgreSQL")]
```

**From records to an explained result:**

```mermaid
flowchart LR
    A["Synthetic records<br/>platform, bank, AA-style, cash"] --> B["Cleaning<br/>duplicates, transfers, loans"]
    B --> C["Monthly cash flow<br/>net of work costs"]
    C --> D["Income analysis<br/>variation, P25"]
    D --> F["Affordability<br/>maximum EMI"]
    F --> G["Stress test<br/>normal, lean, severe"]
    G --> H["Assessment<br/>outcome, reasons, risks"]
    H --> I["Saved snapshot"]
```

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

### Folders

```
backend/
  app/api/        HTTP routes            app/engine/   financial logic
  app/services/   load, calculate, save  app/models/   tables      app/schemas/  request and response types
  migrations/     Alembic migrations     scripts/      demo data, test runner      tests/
frontend/
  src/worker/     Worker Application     src/lender/   Lender Dashboard
  src/api/        typed API client       src/lib/      formatting, receipt reading
  e2e/            browser tests          android/      Capacitor Android project
render.yaml, frontend/vercel.json        hosting settings, without secrets
```

## 5. The five mandatory FZ-4 capabilities

All five are implemented and covered by automated tests.

| # | Capability | What the prototype does | Engine | Tests (`backend/tests/`) |
|---|---|---|---|---|
| 1 | **Multi-source income consolidation** | Combines platform, bank, Account Aggregator-style and cash records. Detects duplicates across feeds; excludes own transfers, loans and failed payments | `cleaning.py`, `cashflow.py` | `test_phase3_cleaning.py` |
| 2 | **Volatility and irregular patterns** | Measures variation, late payouts, dependence on one source, months without income, and seasonality from 24 months of records | `income.py` | `test_phase4_income.py` |
| 3 | **Normal, lean and severe stress testing** | Tests the proposed EMI in three income scenarios and shows the distance from the buffer | `stress.py` | `test_phase6_stress.py` |
| 4 | **Conservative affordability** | Works out the maximum EMI after essential expenses, existing EMIs and a cash buffer. An EMI found in the records but not declared is still counted | `affordability.py` | `test_phase5_affordability.py` |
| 5 | **Explainable assessment** | Gives an outcome, reasons, risks and recommendations that are checked against the numbers | `assessment.py`, `messages.py` | `test_phase7_assessment.py` |

The possible outcomes are *within capacity*, *conditional*, *outside capacity*, *no proposed EMI* and *more data needed*. None is a loan decision.

## 6. Financial calculation methodology

```
Maximum affordable EMI = conservative income − essential expenses − existing EMIs − liquidity buffer
Headroom               = maximum affordable EMI − proposed EMI
```

**Conservative income** is the 25th percentile (P25) of monthly net income: about three months in four were at or above it. It needs at least six usable
months. If the formula gives less than zero, the maximum is ₹0 and the shortfall is shown separately.

### Ravi's example

Ravi is a synthetic delivery partner with two platforms and cash work. His 12 monthly net incomes range from ₹18,500 to ₹41,500.

| Step | Amount |
|---|---:|
| Average monthly income | ₹29,000 |
| **Conservative income (P25)** | **₹25,500** |
| − Essential expenses | ₹15,000 |
| − Existing EMI | ₹3,500 |
| − Liquidity buffer | ₹2,500 |
| **= Maximum affordable EMI** | **₹4,500** |
| Proposed EMI | ₹3,800 |
| **Headroom** | **₹700** |

### Stress test with the ₹3,800 EMI

Each month must cover ₹24,800: expenses, both EMIs and the buffer.

| Scenario | Monthly income | Against the buffer |
|---|---:|---:|
| Normal | ₹29,000 | +₹4,200 |
| Lean | ₹22,000 | −₹2,800 |
| Severe | ₹14,500 | −₹10,300 |

**Outcome: conditional.** The EMI fits the careful estimate, but Ravi needs a plan for low-earning months. A minus is a shortfall against the buffer, not
a predicted default. Ravi's scenario incomes are set in his profile. Workers without their own use 100%, 75% and 50% of average income.

### Why not simply use the average?

> **₹8,000 is a maximum EMI, not an income.** It is what the same formula gives when average income replaces conservative income:
> 29,000 − 15,000 − 3,500 − 2,500 = **₹8,000**, which is ₹3,500 more than FlexiCredit's ₹4,500.

To illustrate the difference, we applied each maximum EMI to Ravi's 12 synthetic months:

| New EMI | Months below the ₹2,500 buffer |
|---|---:|
| ₹8,000, from average income | 6 of 12 |
| ₹4,500, from conservative income | 2 of 12 |

This is a worked example on the same months that produced the P25 figure. It is not a measured impact and not a prediction. The ₹8,000 comparison is a
simplified baseline of our own, not any lender's actual method.

## 7. Advanced features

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

## 8. Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript 7, Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, Axios, Recharts |
| Backend | Python 3.13, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic, pandas, NumPy, Pillow |
| Database | PostgreSQL 19 |
| Android | Capacitor 9 |
| Receipt reading | Tesseract.js 7, on the device, English only |
| Testing | pytest, Vitest, Playwright, axe |
| Demo hosting | Vercel (website), Render (API), Neon (PostgreSQL), all on free plans |

## 9. Backend API overview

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
view, and workers are limited to the chosen profile. This is demo scoping, **not user authentication**. More detail: [backend/README.md](backend/README.md).

## 10. Database and data model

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

## 11. Local development

For Windows PowerShell. You need Python 3.13, Node.js 26, PostgreSQL 19 and, for browser tests, Microsoft Edge. Keep the folder path short: some packages fail in very long paths.

**1. Get the code.** The repository is private, so Git asks you to sign in to GitHub.

```powershell
git clone https://github.com/Yash-Salunkhe19/FlexiCredit_QUADRA.git C:\dev\flexicredit
```

**2. Create the database.** It asks for your PostgreSQL password.

```powershell
& "C:\Program Files\PostgreSQL\19\bin\createdb.exe" -U postgres flexicredit
```

**3. Install the backend.**

```powershell
cd C:\dev\flexicredit\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Put your own database user and password in `backend/.env`. Git ignores this file: never commit it.

**4. Create the tables, load the synthetic profiles and start the API.**

```powershell
alembic upgrade head
python scripts/demo_data.py
uvicorn app.main:create_app --factory --port 8000
```

**5. Start the frontend** in a second terminal.

```powershell
cd C:\dev\flexicredit\frontend
npm ci
npm run dev
```

**6. Open** http://localhost:5173. Keep port 5173, which the backend accepts by default. No passcode is needed locally.

## 12. Environment variables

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

## 13. Testing

| Suite | Folder | Command |
|---|---|---|
| Backend | `backend` | `python scripts/run_tests.py` |
| Frontend unit tests | `frontend` | `npm test` |
| Types, unit tests, build, browser and hosted-demo tests | `frontend` | `npm run verify` |
| Android build in a desktop browser | `frontend` | `npm run build:android`, then `npm run e2e:android` |

The backend and browser suites need `TEST_DATABASE_URL`. **No test uses the demo database:** each run creates temporary databases and removes them. Run the large suites one
after the other, because together they can overload a laptop.

**Results on 29 December 2026:**

| Suite | Passed |
|---|---:|
| Backend | 311 of 311 |
| Frontend unit tests | 65 of 65 |
| Website browser tests | 151 of 151 |
| Hosted-demo tests, run locally | 7 of 7 |
| Android build, in a desktop browser | 5 of 5 |

**Manual checks by the team, with demo data:**

- **Hosted website:** a worker submitted a repayment, it appeared in the lender's Payment Review, and the record was still there after a refresh. A sample UPI receipt was also uploaded:
  OCR extracted transaction details, and the lender could see the record. This tested the prototype's workflow. It does not prove that any money was settled by a bank.
- **Android phone:** the signed release APK was installed and launched on a physical phone. This does not cover every feature, or the complete repayment and OCR workflow, in the release build.

The tests recalculate Ravi's figures, check that explanations never contradict the numbers, plant a deliberate bias to prove the fairness check finds it, and confirm that
a screenshot alone cannot verify a payment. They also cover keyboard use, screen sizes and automated accessibility rules.

## 14. Android app

The Android app packages the Worker Application with Capacitor. After the demo passcode, it opens Ravi's profile directly. The Lender Dashboard is used on the web.

| | |
|---|---|
| Package | `com.quadra.flexicredit`, version 1.0 |
| Android version | 8.0 (API 26) or newer |
| Project folder | `frontend/android` |

If `frontend/android` is missing, the Android work has not been merged into your branch yet. Use `feat/android-worker-apk`.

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

## 15. Live demo

| Part | Address |
|---|---|
| Website: Worker Application and Lender Dashboard | https://flexi-credit-quadra.vercel.app |
| API health check | https://flexicredit-api.onrender.com/api/v1/health |

- **Passcode.** The demo asks for a passcode, which Team QUADRA shares privately. It is not published here.
- **First visit.** The free API sleeps when unused and can take about a minute to wake. Open the health check first and reload until it shows `"status":"ok"`.
- **Shared demo.** Everyone uses the same synthetic data. Do not enter real personal or payment details.

Follow [DEMO_GUIDE.md](DEMO_GUIDE.md) for the complete walkthrough. Hosting is described in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

## 16. Current limitations and roadmap

### Current limitations

| Area | Limitation |
|---|---|
| Data | All assessment data is synthetic. There is **no live bank, Account Aggregator, UPI or credit bureau connection** |
| Method | P25 describes past earnings and does not predict income. Stress percentages, resilience weights and alert limits are not calibrated on real outcomes |
| Access | A shared passcode and selectable roles, not user accounts. A reviewer's name is typed in and cannot be proven |
| Receipts | Reading works in English only, can be wrong and often misses the amount. A receipt does not prove a payment |
| Alerts | Shown in the app only |
| Fairness | Tests the worker-category label only, on synthetic profiles |
| Languages | Hindi and Marathi have not been reviewed by fluent speakers. Some calculation notes are in English only |
| Verification | The hosted repayment workflow was checked manually with demo data only, not against real bank settlement. The signed Android release was installed and launched on one physical phone, but not every feature, nor the complete repayment and OCR workflow, was tested in that build. No load test or screen-reader test was done |

FlexiCredit is a prototype and is not ready for real borrowers or real financial data.

### Roadmap

None of the following exists yet.

| Stage | Planned work |
|---|---|
| **Next** | Full feature testing of the Android release on several phones, review by fluent Hindi and Marathi speakers, automated checks on every change |
| **Pilot preparation** | Real sign-in with separate roles, consent and data-retention rules, security review |
| **Better method** | Stress levels based on each worker's own volatility, and calibration on consented, real data |
| **Wider reach** | Push or SMS alerts, more languages, offline support |
| **Integration** | Account Aggregator and payment confirmation through licensed partners |

### Potential impact

FlexiCredit could help workers judge a repayment before committing to it, and give lenders evidence for people whom salary-based checks overlook. This has not been measured. A pilot
should track missed EMIs, months in which the buffer is kept, how well workers understand their results, and how often applicants without payslips can be assessed.

## Further documentation

| Document | Content |
|---|---|
| [DEMO_GUIDE.md](DEMO_GUIDE.md) | Demonstration walkthrough and expected amounts |
| [backend/README.md](backend/README.md) | API details and calculation assumptions |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Free hosting setup |

---

**Team QUADRA** · Vishwakarma Institute of Technology, Pune · INCURSION 2027 · FZ-4 Financial Inclusion
