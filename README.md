<div align="center">

<img src="docs/images/logo.svg" width="84" alt="FlexiCredit logo">

# FLEXICREDIT

### Credit that adapts to how people earn.

FlexiCredit is an income-aware financial affordability and resilience platform designed for gig workers and individuals with irregular income.
It helps workers understand what they can sustainably repay while providing lenders with explainable financial insights.

**INCURSION 2027** · **Financial Inclusion | FZ-4** · **Team QUADRA** · Vishwakarma Institute of Technology, Pune

![React 19](https://img.shields.io/badge/React-19-102B46?logo=react&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.13-102B46?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-19-102B46?logo=postgresql&logoColor=white)
![Capacitor 9](https://img.shields.io/badge/Android-Capacitor_9-102B46?logo=android&logoColor=white)

[**Live application**](https://flexi-credit-quadra.vercel.app/) · [**Demo guide**](docs/DEMO_GUIDE.md) · [**Screenshots**](#see-it-working) · [**Run it locally**](#run-it-locally) · [**Verification report**](docs/FINAL_SYSTEM_VERIFICATION_REPORT.md)

</div>

![Lender Dashboard: Ravi's affordability assessment](docs/screenshots/lender-affordability.png)

## Quick access

| | Link | Good to know |
|---|---|---|
| **Live application** | https://flexi-credit-quadra.vercel.app/ | Choose the Worker Application or the Lender Dashboard on the first page. Asks for the demo passcode |
| **Demo video** | **[INSERT FINAL INCURSION DEMO VIDEO URL]** | To be added by Team QUADRA before submission |
| **Backend** | https://flexicredit-api.onrender.com | API only, so its main page answers "access denied". Check it with the [health page](https://flexicredit-api.onrender.com/api/v1/health) |
| **Walkthrough** | [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md) | Every screen, with the amounts to expect |
| **Evidence** | [docs/FINAL_SYSTEM_VERIFICATION_REPORT.md](docs/FINAL_SYSTEM_VERIFICATION_REPORT.md) | What was tested, when, and what was not |

> **Passcode:** available privately from Team QUADRA. It is not published here.
>
> **First visit:** the free backend sleeps when unused and can take about a minute to wake.

## The problem

Gig workers often earn through several platforms and cash work, and their income changes every month. Checks that assume a fixed salary say little about what
they can safely repay.

| | Challenge | Why it matters |
|---|---|---|
| 1 | **Income volatility** | A good month can be followed by a poor one |
| 2 | **Fragmented income information** | Earnings are spread across platforms, bank records and cash |
| 3 | **Limited formal credit history** | There may be no payslip or credit record to assess |
| 4 | **Uncertain repayment capacity** | An EMI that suits an average month can fail in a weak one |

> **How can we assess sustainable repayment capacity when income is irregular, financial data is fragmented and formal credit history is limited?**

## Our solution

### One financial intelligence engine. Two connected experiences.

The same assessment answers two different questions. Neither application calculates its own figures, so both always show the same numbers.

| **Worker Android Application** (also on the web) | **Lender Web Dashboard** |
|---|---|
| *"What can I safely repay?"* | *"What supports this assessment?"* |
| **Financial Dashboard:** income, expenses, EMIs and savings | **Applicant Financial Assessment:** the full picture for each applicant |
| **Income Analysis:** several sources, average and careful estimate | **Affordability Analysis:** maximum EMI, headroom and average-income comparison |
| **Financial Readiness:** the affordability calculation, step by step | **Repayment Stress Analysis:** normal, lean and severe months |
| **Financial Simulator:** "what if I earn less or cannot work?" | **Financial Digital Twin:** the same what-if engine, for the lender |
| **Repayment Planner:** durations, instalments and dates compared | **Explainability Reports:** data used, reasons, risks and recommendations |
| **Insights:** in-app alerts, suggestions and resilience score | **Fairness Lab:** does the worker-category label change a result? |
| **My Repayments:** report a repayment, with optional receipt OCR | **Payment Review:** check reported repayments against independent evidence |
| English, Hindi and Marathi | English, with explanations also in Hindi and Marathi |

The **Emergency Shock Detector** has no screen of its own. It finds unusual changes, such as an income drop or a payout gap, and shows them as alerts inside the
applications, mainly on the worker's Home and Insights screens.

## See it working

These are real screens of the application, running locally with synthetic profiles and sample repayments. The worker screens were captured in a phone-sized browser. The Android app packages the same screens.

### Worker Application

| Dashboard | Income Analysis | Financial Readiness |
|:---:|:---:|:---:|
| <img src="docs/screenshots/worker-dashboard.png" width="250" alt="Worker dashboard with latest income, expenses, EMIs and savings"> | <img src="docs/screenshots/worker-income.png" width="250" alt="Twelve months of income with the average and the careful estimate"> | <img src="docs/screenshots/worker-readiness.png" width="250" alt="Step-by-step calculation of the 4,500 rupee maximum EMI"> |
| Income, commitments and savings in one place | The average hides the weak months | Every step to ₹4,500 is visible |
| **Financial Simulator** | **Repayment Planner** | **Insights** |
| <img src="docs/screenshots/worker-simulator.png" width="250" alt="Simulator with 20 percent lower income"> | <img src="docs/screenshots/worker-planner.png" width="250" alt="Repayment durations compared"> | <img src="docs/screenshots/worker-insights.png" width="250" alt="Alert that savings are low, with a suggestion"> |
| 20% less income leaves no room for a new EMI | A lower EMI can cost more overall | An alert, its reason and what may help |

### Lender Dashboard

| Stress Analysis | Financial Digital Twin |
|:---:|:---:|
| <img src="docs/screenshots/lender-stress.png" width="430" alt="Normal, lean and severe months compared with the required buffer"> | <img src="docs/screenshots/lender-digital-twin.png" width="430" alt="Current and simulated results compared"> |
| **Explainability Report** | **Fairness Lab** |
| <img src="docs/screenshots/lender-explainability.png" width="430" alt="Assessment report with data used, risks and recommendations"> | <img src="docs/screenshots/lender-fairness.png" width="430" alt="Seven profiles checked with four category labels"> |
| **Payment Review** | **Portfolio Overview** |
| <img src="docs/screenshots/lender-payment-review.png" width="430" alt="Reported repayments waiting for review"> | <img src="docs/screenshots/lender-overview.png" width="430" alt="Latest assessments of all synthetic applicants"> |

The Affordability Assessment is shown at the top of this page.

## How FlexiCredit works

```mermaid
flowchart TB
    subgraph P["1 · Prepare the records"]
        direction LR
        A["Financial records<br/>platforms, bank, cash (synthetic)"] --> B["Ingestion and<br/>consolidation"] --> C["Cleaning and categorisation<br/>duplicates, own transfers, loans"]
    end
    subgraph Q["2 · Calculate with fixed, visible rules"]
        direction LR
        D["Income and<br/>expense analysis"] --> E["Conservative<br/>income estimation"] --> F["Affordability<br/>engine"] --> G["Liquidity and<br/>stress analysis"]
    end
    subgraph R["3 · Explain to both sides"]
        direction LR
        H["Explainable<br/>financial assessment"] --> W["Worker Android<br/>Application"]
        H --> L["Lender<br/>Dashboard"]
    end
    P --> Q --> R
```

### Example: what can Ravi afford?

Ravi is a synthetic delivery partner. All figures below are illustrative and do not describe a real customer.

| Parameter | Value |
|---|---:|
| Average monthly income | ₹29,000 |
| **Conservative income** | **₹25,500** |
| Essential expenses | ₹15,000 |
| Existing EMI | ₹3,500 |
| Liquidity buffer | ₹2,500 |
| **Maximum affordable new EMI** | **₹4,500** |
| Example proposed EMI | ₹3,800 |

```text
Maximum Affordable EMI = Conservative Income - Essential Expenses - Existing EMI - Liquidity Buffer
                       = ₹25,500 - ₹15,000 - ₹3,500 - ₹2,500
                       = ₹4,500
```

**Why conservative income?** It is the 25th percentile of his monthly income, so about three months in four were at or above it. The same formula with his average income
would suggest ₹8,000, which relies on his better months.

**Then it is stress-tested.** With the ₹3,800 EMI, a normal month ends ₹4,200 above his buffer, a lean month ₹2,800 below it and a severe month ₹10,300 below it. The outcome is
therefore *conditional*: the EMI fits, but he needs a plan for weak months. A shortfall is not a predicted default.

## Features and innovation

**Core financial intelligence**

| Feature | Description |
|---|---|
| **Multi-source Income Analysis** | Consolidates income from several sources, and removes duplicates and money that is not income |
| **Conservative Income Estimation** | Looks beyond average earnings. With fewer than six usable months, it asks for more data instead of guessing |
| **Explainable Affordability Engine** | Calculates an affordable EMI after expenses, existing EMIs and a liquidity buffer |
| **Three-Level Stress Simulation** | Tests normal, lean and severe months |
| **Explainability** | Shows the data, reasons, risks and recommendations behind every assessment |

**Additional innovations**

| Feature | Description |
|---|---|
| **Financial Digital Twin** | What-if simulation of lower income, days without work or extra costs. It saves nothing and predicts nothing |
| **Emergency Shock Detector** | Five rules that flag unusual changes in the available records |
| **Financial Resilience Score** | A view of financial cushion from 0 to 100. It is not a credit-bureau score |
| **Adaptive Repayment Planning** | Compares repayment options against capacity. It never changes an active loan |
| **Fairness Lab** | A limited check of whether the worker-category label alone changes a result |
| **Receipt OCR** | Reads details from a submitted receipt with Tesseract.js. The worker checks them before sending |

### How this differs from a salary-led check

| | Salary-led affordability check | FlexiCredit |
|---|---|---|
| **Income** | One fixed or average figure | Month-by-month pattern across sources |
| **Weak months** | Easily hidden by the average | The starting point of the calculation |
| **Tests** | One calculation | Normal, lean and severe months |
| **Result** | Often a yes or no | A limit, with reasons and risks. The lender decides |

This compares approaches in general. It does not describe any particular lender's method.

## System architecture

```mermaid
flowchart LR
    WA["Worker Android app<br/>Capacitor"] -->|HTTPS| API
    WW["Worker web app<br/>React"] -->|HTTPS| API
    LD["Lender Dashboard<br/>React"] -->|HTTPS| API
    subgraph BE["FastAPI backend"]
        API["API<br/>validation, demo access"] --> SV["Services"]
        SV --> EN["Financial intelligence engine<br/>rule-based"]
    end
    SV <--> DB[("PostgreSQL")]
```

- **One engine.** All financial logic is in [`backend/app/engine`](backend/app/engine), without any database or web code, so it can be tested alone.
- **Saved evidence.** PostgreSQL stores records, assessments and reported repayments. A saved assessment keeps its inputs and does not change later.
- **Private receipts.** OCR runs on the worker's own device. The receipt image is sent only if the worker submits it.
- **Kept apart.** Reported repayments never influence an affordability result.

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS |
| **Backend** | Python 3.13, FastAPI, SQLAlchemy, Alembic, pandas |
| **Database** | PostgreSQL (hosted on Neon) |
| **Android** | Capacitor 9 |
| **OCR** | Tesseract.js |
| **Testing** | pytest, Vitest, Playwright, axe |
| **Deployment** | Vercel (website), Render (API) |

API endpoints, data model, settings and the mapping to the FZ-4 requirements are in the [technical reference](docs/TECHNICAL_REFERENCE.md).

## Try the demo

Open the [live application](https://flexi-credit-quadra.vercel.app/) and enter the demo passcode.

| As a **worker** | As a **lender** |
|---|---|
| 1. Type `ravi` under **Demo profile** and press **Open app** | 1. On the first page, press **Open dashboard**, then **Applicants** → **Ravi** |
| 2. His app opens in Hindi. Choose English at the top if you prefer | 2. **Affordability Assessment:** ₹4,500 maximum, ₹3,800 proposed |
| 3. **Home** shows the overview. **See how this is worked out** opens the calculation | 3. **Stress Testing:** normal, lean and severe months |
| 4. **Income** shows monthly earnings and sources | 4. **Financial Digital Twin:** choose a change, then **Run simulation** |
| 5. **Simulator:** choose −20% and see the limit fall to ₹0 | 5. **Explainability:** reasons, risks and recommendations |
| 6. **Insights** shows alerts, and **Compare repayment options** opens the planner | 6. **Fairness Lab** and **Payment Review** are in the side menu |

Everyone shares the same synthetic data, so please do not enter real personal or payment details. Full walkthrough: [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md).

## Run it locally

**You need** Python 3.13, Node.js 26 and PostgreSQL 19. Android also needs Android Studio, and browser tests need Microsoft Edge. The commands are for Windows PowerShell,
where the project was developed. Use a short folder path, because some packages fail in very long ones.

```powershell
git clone https://github.com/Yash-Salunkhe19/FlexiCredit_QUADRA.git C:\dev\flexicredit
```

### Backend

**1. Create the database.** It asks for your PostgreSQL password.

```powershell
& "C:\Program Files\PostgreSQL\19\bin\createdb.exe" -U postgres flexicredit
```

**2. Install, and create your settings file.**

```powershell
cd C:\dev\flexicredit\backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

In `backend/.env`, replace `USER` and `PASSWORD` in `DATABASE_URL` and `TEST_DATABASE_URL` with your own database user. Leave `DEMO_ACCESS_TOKEN` empty. Git ignores this file: never commit it.

**3. Create the tables, load the seven synthetic profiles and start the API.**

```powershell
alembic upgrade head
python scripts/demo_data.py
uvicorn app.main:create_app --factory --port 8000
```

API documentation is then at http://127.0.0.1:8000/docs.

### Frontend

In a second terminal:

```powershell
cd C:\dev\flexicredit\frontend
npm ci
npm run dev
```

Open http://localhost:5173. No passcode is needed locally. The defaults already point to the local backend. To change them, copy `.env.example` to `.env`.

### Android

The template connects the app to the hosted API and contains no secret. The build needs Android SDK platform 37 and JDK 21 or newer, such as the one in Android Studio.

```powershell
cd C:\dev\flexicredit\frontend
Copy-Item .env.android.example .env.android
npm run build:android
npx cap sync android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android
.\gradlew.bat assembleDebug
```

The APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. If the SDK is not found, open `frontend/android` once in Android Studio.
More detail: [Android](docs/TECHNICAL_REFERENCE.md#android-app). Hosting your own copy: [deployment guide](docs/DEPLOYMENT_GUIDE.md).

## Testing and validation

**Automated tests on the current code, 31 December 2026** (local computer, temporary databases):

| Suite | Result |
|---|---|
| Backend: calculations, API and database | 311 of 311 passed |
| Frontend unit tests and TypeScript check | 65 of 65 passed, no type errors |
| Browser: both applications, agreement between them, screen widths, accessibility | 151 of 151 passed in the last full run |
| Browser: hosted-demo passcode flow, against a local copy | 7 of 7 passed |
| Browser: Android web build in a desktop browser | 5 of 5 passed |

**Two earlier full browser runs were not clean.** One had four page-load timeouts while the computer was busy. The other had one failure, in a test that compared two replies
before both had been read. That test now waits for both replies, and no application code was changed. The details are in the
[verification report](docs/FINAL_SYSTEM_VERIFICATION_REPORT.md#addendum-31-december-2026).

| Other evidence | Scope |
|---|---|
| Team audit of the calculations, 27 December 2026 | 409 values recalculated separately from the engine, with no differences, on the earlier version `d5b9f07` |
| Hosted website | The team tested reporting and reviewing a repayment by hand, with demo data |
| Android | The signed release app was installed and opened on a physical phone. Not every feature was tested there |
| **Not tested** | Many users at once, real financial data, real borrowers, a security penetration test, screen readers with real users |

To repeat the tests, see [Running the tests](docs/TECHNICAL_REFERENCE.md#running-the-tests). They never use the demo database.

## Data, security and limitations

FlexiCredit is a working prototype. It is not ready for real borrowers or real financial data.

| Area | What you should know |
|---|---|
| **Data** | All financial records are synthetic, in an Account Aggregator-inspired format. There is **no live Account Aggregator, FIP or bank connection**, and nothing here is verified bank information |
| **Engine** | Explainable, rule-based calculations, not a machine-learning credit score. It supports a decision and never approves or rejects a loan |
| **OCR** | Reads English text from a receipt, can be wrong and often misses the amount. It does not detect edited receipts |
| **Payments** | Payment Review shows repayments that workers reported. Neither OCR nor a review confirms bank settlement |
| **Security** | One shared demo passcode and selectable roles, **not user accounts**. Anyone with the passcode can choose any profile. A reviewer's name is typed in and cannot be proven |
| **Fairness** | Checks only the worker-category label, on seven synthetic profiles. It does not certify the system as unbiased |
| **Alerts** | Shown inside the applications only. No SMS, push or scheduled notifications |
| **Calibration** | Stress levels, alert limits and resilience weights are our own choices, not tuned on real outcomes |
| **Languages** | Hindi and Marathi have not been reviewed by fluent speakers. Some calculation notes are in English only |

## Future scope

None of the following exists yet:

- Consent-based, verified financial data through licensed partners, such as Account Aggregators
- Real sign-in, separate roles and production-grade access control
- Wider fairness validation, and calibration on consented real data
- Push or SMS alerts, and more languages
- Integrations with lenders and payment confirmation services

A pilot would be needed to measure any social impact. None is claimed today.

## Repository guide

```text
FlexiCredit_QUADRA/
├── README.md
├── frontend/              React application
│   ├── src/worker/        Worker Application
│   ├── src/lender/        Lender Dashboard
│   ├── e2e/               browser tests
│   └── android/           Capacitor Android project
├── backend/               FastAPI application
│   ├── app/api/           API routes
│   ├── app/engine/        financial intelligence engine
│   ├── app/models/        database tables
│   ├── migrations/        Alembic migrations
│   ├── scripts/           demo data and test runner
│   └── tests/
├── docs/                  guides, verification report, screenshots
└── render.yaml            API hosting settings, without secrets
```

| Document | Content |
|---|---|
| [Demo guide](docs/DEMO_GUIDE.md) | Worker and lender walkthrough, expected amounts, troubleshooting |
| [Technical reference](docs/TECHNICAL_REFERENCE.md) | FZ-4 mapping, API, data model, settings, Android |
| [Verification report](docs/FINAL_SYSTEM_VERIFICATION_REPORT.md) | Test evidence, known defects and what was not tested |
| [Deployment guide](docs/DEPLOYMENT_GUIDE.md) | Free hosting on Vercel, Render and Neon |
| [Backend README](backend/README.md) | Calculation rules and assumptions |
| [Development history](docs/history) | Earlier status notes, kept for reference |

## References

| Source | Relevance |
|---|---|
| NITI Aayog, *India's Booming Gig and Platform Economy*, June 2022: [report](https://niti.gov.in/sites/default/files/2023-02/25th_June_Final_Report_27062022.pdf), [policy brief](https://www.niti.gov.in/sites/default/files/2022-06/Policy_Brief_India%27s_Booming_Gig_and_Platform_Economy_27062022.pdf) | Suggests cash flow-based loans for workers who are new to credit |
| Reserve Bank of India, [Digital Lending Directions, 2025](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12848) | Expects lenders to collect economic information, including income, before assessing creditworthiness |
| Reserve Bank of India, [Master Direction on NBFC Account Aggregators, 2016](https://rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=10598), as updated | The consent-based framework that inspired the format of our synthetic records |
| Sahamati, [about the Account Aggregator ecosystem](https://sahamati.org.in/about/) | Background for the integration listed under future scope |

These sources give context. FlexiCredit is not endorsed by these organisations, and has not been assessed for regulatory compliance.

---

<div align="center">

**Team QUADRA** · Vishwakarma Institute of Technology, Pune

INCURSION 2027 · FZ-4 Financial Inclusion

</div>
