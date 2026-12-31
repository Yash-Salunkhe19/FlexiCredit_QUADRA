# FlexiCredit demonstration guide

**Credit that adapts to how people earn.** Team QUADRA · INCURSION 2027 · FZ-4 Financial Inclusion

This guide follows one synthetic gig worker, Ravi, through the Worker Application and then the Lender Dashboard. The full journey takes about 8 minutes, and a
[3–5 minute version](#7-short-version-35-minutes) is included.

Everything shown is synthetic. For a quick look first, see the [screenshots](../README.md#see-it-working). The browser test `frontend/e2e/phase8-journey.spec.ts` follows the main Ravi journey, so its key amounts are checked automatically. Repayment reporting
and review have their own tests.

**Contents:**
[1. Prerequisites](#1-prerequisites) ·
[2. Demo access](#2-demo-access) ·
[3. Ravi's example](#3-ravis-financial-example) ·
[4. Worker journey](#4-worker-demonstration-journey) ·
[5. Repayment and review](#5-repayment-submission-and-lender-review) ·
[6. Lender journey](#6-lender-demonstration-journey) ·
[7. Short version](#7-short-version-35-minutes) ·
[8. Accuracy notes](#8-what-to-say-accurately) ·
[9. Troubleshooting](#9-troubleshooting) ·
[10. Reference](#10-reference)

## 1. Prerequisites

| For | You need |
|---|---|
| **Hosted demo** | A current browser, an internet connection and the demo passcode |
| **Android app** | A phone with Android 8.0 or newer, the FlexiCredit APK, an internet connection and the demo passcode |
| **Local demo**, a good backup | The project installed as described in [README](../README.md#run-it-locally). No passcode is needed |

### Before a hosted demonstration

1. **5–10 minutes before**, open https://flexicredit-api.onrender.com/api/v1/health. Reload until it shows `"status":"ok"`. This can take about a minute.
2. Open https://flexi-credit-quadra.vercel.app and enter the passcode.
3. Open the Worker Application and the Lender Dashboard once each, so that the database is awake too.
4. Open `/worker/repayments` and `/lender/payments`. The team has tested this workflow on the hosted demo with sample data, but check it again on the day. If either shows an error, leave out [section 5](#5-repayment-submission-and-lender-review) or show it locally.
5. Prepare a **sample** receipt image without real personal details.
6. If you use the Android app, try every screen you plan to show on the same phone and network beforehand. The signed release has been installed and launched on a physical phone, but not every feature was tested in it.
7. Keep the local demo or a screen recording ready in case the network fails.

### Starting the local demo

Start PostgreSQL. Then, in one terminal, add any missing demo data and start the backend:

```powershell
cd C:\dev\flexicredit\backend
.venv\Scripts\python scripts\demo_data.py
.venv\Scripts\python -m uvicorn app.main:create_app --factory --port 8000
```

In a second terminal, build and start the frontend:

```powershell
cd C:\dev\flexicredit\frontend
npm run build
npm run preview
```

Check that http://127.0.0.1:8000/api/v1/health/database says `connected`, then open http://localhost:5173.

## 2. Demo access

| | |
|---|---|
| Website | https://flexi-credit-quadra.vercel.app |
| Passcode | Shared privately by Team QUADRA. **It is not published in this repository** |

1. Open the website and enter the passcode under **Demo access**, then press **Continue**. It is kept only for that browser tab.
2. **Worker Application:** type `ravi` under **Demo profile** and press **Open app**.
3. **Lender Dashboard:** press **Open dashboard**.

Ravi's app opens in **Hindi**, his preferred language. Use the menu at the top to change it to English or Marathi.

The Android app asks for the same passcode and then opens Ravi's profile directly. The Lender Dashboard is shown on the website.

> Do not show the passcode on a shared screen, in a recording or in screenshots. It is shared by everyone who sees the demo and is not a personal sign-in.

## 3. Ravi's financial example

Ravi is a synthetic delivery partner. Two platforms and cash work provide 55%, 30% and 15% of his earnings.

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

### Normal, lean and severe months

With the proposed EMI, each month must cover ₹24,800: expenses, both EMIs and the buffer.

| Scenario | Monthly income | Against the buffer | Meaning |
|---|---:|---:|---|
| Normal | ₹29,000 | +₹4,200 | The buffer is kept |
| Lean | ₹22,000 | −₹2,800 | The buffer is used up and ₹300 is still missing |
| Severe | ₹14,500 | −₹10,300 | The buffer is used up and ₹7,800 is still missing |

**Outcome: Conditional.** The EMI fits the careful estimate, but not every scenario.

> **About the ₹8,000 comparison.** ₹8,000 is a **maximum EMI calculated from average income**, not an income: 29,000 − 15,000 − 3,500 − 2,500 = ₹8,000. FlexiCredit's
> conservative maximum is ₹4,500, which is ₹3,500 lower. It is our own simplified baseline, not a real lender's method.

## 4. Worker demonstration journey

Open `ravi`, show the Hindi screen briefly, then choose English at the top.

| # | Screen and route | Do | Expect | Say |
|---|---|---|---|---|
| 1 | **Home** `/worker` | Point at the cards | Expenses ₹15,000, existing EMIs ₹3,500, maximum EMI ₹4,500 | "His whole situation is in one place" |
| 2 | **Income** `/worker/income` | Open **Income** | Average ₹29,000, careful estimate ₹25,500, lowest ₹18,500, highest ₹41,500 | "The average hides the weak months" |
| 3 | **Readiness** `/worker/readiness` | Home → **See how this is worked out** | 25,500 − 15,000 − 3,500 − 2,500 = ₹4,500. The planned ₹3,800 leaves ₹700 | "Every step is visible" |
| 4 | **Simulator** `/worker/simulator` | Enter 20% lower income and 3 days without work, for every month | Income ₹20,523.08, ₹1,776.92 short, maximum EMI ₹0 | "He sees the risk before he borrows. Nothing is saved" |
| 5 | **Planner** `/worker/planner` | Readiness → **Compare repayment options**, then choose 24 months | 12 months: ₹3,800 EMI, ₹5,413.70 interest. 24 months: ₹2,124.69 EMI, ₹10,806.26 interest | "A lower EMI costs more overall" |
| 6 | **Insights** `/worker/insights` | Open **Insights** | "Savings are low", and a cushion of 26.4 out of 100 | "A reason and a next step, not just a warning" |
| 7 | **Language** | Switch to Hindi or Marathi | The words change. The amounts do not | "Explanations people can read" |

`/worker/simulator?less=20` opens the simulator with 20% lower income already filled in.

## 5. Repayment submission and lender review

This shows how a worker's report and independent proof are kept apart.

> On the shared hosted demo, a reviewed repayment stays in the history and cannot be deleted. Use sample details only.

### Worker: report a repayment

| # | Route | Do | Expect |
|---|---|---|---|
| 1 | `/worker/repayments` | Home → **Open My Repayments** → **Add a repayment** | The form opens |
| 2 | `/worker/repayments/new` | Enter ₹3,800, today's date, UPI, and a made-up reference. The reference and receipt are optional | |
| 3 | Same | Optional: add the sample receipt and press **Read details from the image** | Any details found are filled in, marked "Read from the image. Please check it." |
| 4 | Same | **Check before sending**, tick the confirmation, then **Send for review** | "Repayment added" |
| 5 | `/worker/repayments` | See all repayments | Status: **Unverified – Awaiting Review** |

### Lender: review it

| # | Route | Do | Expect |
|---|---|---|---|
| 1 | `/lender/payments` | Open the new repayment | Reported details, the receipt and the history |
| 2 | `/lender/payments/:repaymentId` | Read the **Verify** section | It needs an independent source: **Our own account statement**, **Payment provider** or **Person or company paid** |
| 3 | Same | Choose **Reject**, enter the reason "Sample payment, cannot be confirmed" and a sample reviewer name, then press **Reject this repayment** | The decision is saved and added to the history |
| 4 | `/worker/repayments` | Open the repayment as Ravi | He sees the status and the reason |

**Reject is the honest choice here**, because a made-up payment has no independent evidence. If you demonstrate **Verify**, say clearly that the source you enter is a sample.

**Say:** "A screenshot can be edited, so it never verifies a payment. And no status here changes his income, EMIs or assessment."

### OCR limitations

Receipt reading uses Tesseract.js, on the worker's own device.

- It reads **English text only**.
- It can be wrong and **often misses the amount**. Every detail must be checked, and can always be typed in.
- The first use downloads about 7 MB on the website, so do this once before presenting. The Android app already contains these files.
- JPG, PNG and WEBP images up to 5 MB are accepted.
- It only reads text. It **does not detect edited or fake receipts**.
- On the hosted demo, it extracted transaction details from a sample UPI receipt. It has not been tested with a wide range of real receipts, and the complete repayment and OCR workflow has not been
  tested in the Android release.

## 6. Lender demonstration journey

From the worker's app: **Profile** → **Choose another demo profile** → **Open dashboard** → **Applicants** → **Ravi**. If you use the Android app, open the website on a computer instead.

| # | Screen and route | Expect | Say |
|---|---|---|---|
| 1 | **Applicant profile** `/lender/applicants/ravi` | The same ₹29,000, ₹25,500 and ₹4,500 | "One engine, two views" |
| 2 | **Income Intelligence** `/lender/income/ravi` | Three sources, moderate variation (19.8%), and how P25 was calculated | "No black box" |
| 3 | **Affordability Assessment** `/lender/affordability/ravi` | Maximum ₹4,500, proposed ₹3,800, headroom ₹700, and the ₹8,000 average-based maximum EMI | "An average would suggest ₹3,500 more each month" |
| 4 | **Stress Testing** `/lender/stress/ravi` | Normal +₹4,200, lean −₹2,800, severe −₹10,300 | "A shortfall against the buffer, not a predicted default" |
| 5 | **Financial Digital Twin** `/lender/twin/ravi` | Enter 20% and 3 days, choose **Lasting change**, then **Run simulation**: the worker's figures again | "Both sides see the same consequences" |
| 6 | **Repayment Planner** `/lender/repayment/ravi` | The same durations and interest | "It suggests options and changes no loan" |
| 7 | **Explainability** `/lender/explainability/ravi` | Conditional, with data used, reasons, risks and recommendations | "It supports a decision and does not make one" |
| 8 | **Payment Review** `/lender/payments` | Reported repayments and their status | See [section 5](#5-repayment-submission-and-lender-review) |
| 9 | **Fairness Lab** `/lender/fairness` | 7 profiles checked, 0 changed | "The job label alone does not change these results. This does not certify the system as unbiased" |

Unusual changes are flagged by the **Emergency Shock Detector**. It has no page of its own: its alerts appear on the worker's **Home** and **Insights** screens, and behind the bell in the lender's top bar.

**If there is time:** `imran` has only four months of records, so the system asks for more data instead of guessing. `arjun` averages ₹34,000, but his irregular months leave no room for an EMI.

## 7. Short version (3–5 minutes)

| Time | Show | Key message |
|---|---|---|
| 0:00–0:30 | The problem | An average hides the bad months |
| 0:30–1:15 | Worker Home in Hindi, then Income | Three sources; ₹29,000 average, ₹25,500 conservative |
| 1:15–1:45 | Readiness | Every step of ₹4,500 is visible |
| 1:45–2:15 | `/worker/simulator?less=20` | He can test a slow month before borrowing |
| 2:15–3:00 | Lender: Affordability Assessment | A maximum EMI of ₹8,000 from the average, ₹4,500 from conservative income |
| 3:00–3:35 | Lender: Stress Testing | +₹4,200, −₹2,800, −₹10,300 |
| 3:35–4:10 | Explainability, then Fairness Lab | Reasons and limits, stated openly |
| 4:10–4:40 | Payment Review | A screenshot is not proof |
| 4:40–5:00 | Close | Explained decision support that adapts to how people earn |

For 3 minutes, leave out Readiness, Fairness Lab and Payment Review.

## 8. What to say accurately

| Question | Answer |
|---|---|
| Is this AI? | The financial engine uses transparent rules and statistics, not an AI/ML credit-prediction model. Tesseract.js only reads text from receipts |
| Is it connected to banks or Account Aggregator? | No. All assessment data is synthetic and the feeds are simulated |
| Does it approve or reject loans? | No. It estimates and explains, and the lender decides. "Rejected" in Payment Review refers only to a reported repayment |
| Does Payment Review prove that a bank settled the payment? | No. The workflow was tested with demo data, and no bank is connected. A reviewer must check an independent source |
| Is the Resilience Score a credit score? | No. It describes financial cushion, using weights we chose for the prototype |
| Does the Digital Twin predict the future? | No. It is a what-if simulator: it recalculates the result for changes the user enters |
| Does it send alerts? | Alerts and suggestions appear in the app only. There are no push messages or SMS |
| Does it adjust a loan automatically? | No. It compares and suggests options, and never changes an active loan |
| Is it proven to be fair? | We tested whether the worker-category label alone changes a result on seven synthetic profiles. That is a limited check, not a certification |
| Is it secure enough for real use? | Not yet. The passcode is shared and roles are chosen, so real sign-in is needed before real data |
| Who checked the translations? | No fluent speaker has reviewed them yet |
| What is the social impact? | The potential is clear, but it has not been measured. A pilot is needed |

### Known limits of this demonstration

- The hosted demo is shared, so other visitors can add assessments and reported repayments. Amounts in Ravi's profile do not change because of them.
- For `suresh`, two chart labels overlap in the Digital Twin. For `imran`, the Stress Testing message mentions missing records, although the reason is too few months. Ravi's journey is not affected.
- What was and was not tested is listed in the [verification report](FINAL_SYSTEM_VERIFICATION_REPORT.md).

## 9. Troubleshooting

### Hosted demo: cold starts and network errors

The free API sleeps when nobody uses it, and the first request wakes it.

| What you see | Do |
|---|---|
| "Starting the demo service" | Wait. Waking can take about a minute |
| "The demo service did not answer" | Wait a minute, then press **Continue** again. Check the health address from section 1 |
| The health address shows a `502` page | The service is still starting. Reload it every 15–20 seconds |
| "The FlexiCredit service cannot be reached" | Check the internet connection, open the health address, then press **Try again** |
| "The database is currently unavailable" | The database is waking up. Wait a few seconds, then press **Try again** |
| The passcode is not accepted | Check for extra spaces and capital letters. Ask Team QUADRA for the current passcode |
| The passcode is asked for again | Normal in a new tab or after closing the app |
| Only My Repayments or Payment Review shows an error | Press **Try again**, because the service may still be waking up. If the error stays, continue without section 5 |
| Works on the main address, but not on another Vercel address | Use the main address. Others are blocked on purpose |
| Nothing recovers within three minutes | Switch to the local demo or the recording |

### Reporting a repayment

| What you see | Do |
|---|---|
| No reply after **Send for review** | Check **My Repayments** first, because it may already be saved. Then try again |
| "No details could be read" | Type them in. This is expected with some images |
| "You have already submitted a payment with this reference" | Use a different made-up reference |
| "The decision was not saved" | Press **Show the latest details**: the repayment changed in the meantime |

### Android app

| What you see | Do |
|---|---|
| The website works, but the app cannot reach the service | The API's `CORS_ORIGINS` must include `https://localhost` |
| "App not installed" | Uninstall the older FlexiCredit app first. Debug and release versions can have different signing keys |
| The app keeps loading at first | The API is waking up. Wait a minute, then press **Try again** |

### Local demo

| What you see | Do |
|---|---|
| "The FlexiCredit service cannot be reached" | Start the backend again, then press **Try again** |
| 503, or the health check does not say `connected` | Start PostgreSQL, then reload |
| The backend starts, but My Repayments fails | The database is missing an update. Back it up, then run `alembic upgrade head` in `backend` |
| "Port 5173 is already in use" | A frontend is already running. Use it or close its window |
| The wrong person or language opens | Close the tab and start again at http://localhost:5173 |

## 10. Reference

### The seven synthetic profiles

| Id | Shows | Average | Conservative (P25) | Maximum EMI | Proposed EMI | Outcome |
|---|---|---:|---:|---:|---:|---|
| `ravi` | Main story: two platforms and cash | ₹29,000 | ₹25,500 | ₹4,500 | ₹3,800 | Conditional |
| `meena` | Stable weekly earnings | ₹36,166.67 | ₹36,000 | ₹8,500 | ₹6,000 | Conditional |
| `arjun` | Highly irregular, one month without income | ₹34,000 | ₹16,500 | ₹0 | ₹5,000 | Outside capacity |
| `fatima` | Three platforms, less dependent on one | ₹29,500 | ₹27,875 | ₹10,875 | ₹5,000 | Conditional |
| `suresh` | Cash wages, recent loss of income, four alerts | ₹14,041.67 | ₹13,750 | ₹450 | ₹2,000 | Outside capacity |
| `kavita` | Seasonal peak over 24 months | ₹26,583.33 | ₹19,750 | ₹4,750 | ₹3,000 | Conditional |
| `imran` | Only four months of records | ₹25,500 | None | None | ₹3,000 | More data needed |

### What is saved during a demo

| Action | Saved? |
|---|---|
| Simulator, planner, stress test, Fairness Lab | No |
| **Run assessment** in the Lender Dashboard | Yes, a new assessment each time |
| Reporting or reviewing a repayment | Yes |

### Reset the local demo data

This **permanently deletes** the records, saved assessments and reported repayments of the seven synthetic profiles, then creates the profiles again. Other workers are not touched. Make a backup
first if you want to keep anything. The command changes nothing unless you give the database's name, and it refuses to run when `APP_ENV=production`.

```powershell
cd C:\dev\flexicredit\backend
.venv\Scripts\python scripts\demo_data.py --reset flexicredit
```
