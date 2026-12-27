# Demo guide

About 8 minutes with one profile, Ravi. Everything shown is synthetic. The browser test
`frontend/e2e/phase8-journey.spec.ts` clicks through the same story, so the amounts below are checked on every test run.

## 1. Prepare

Install once as described in `README.md`. Then, before each demo:

1. Close heavy programs. If you have just run the full tests, wait a few minutes: a laptop short of memory can stall.
2. Check the data. This adds only what is missing:

   ```powershell
   cd C:\dev\flexicredit\backend
   .venv\Scripts\python scripts\demo_data.py
   ```

3. Start the backend and leave the window open:

   ```powershell
   .venv\Scripts\python -m uvicorn app.main:create_app --factory --port 8000
   ```

4. In a second terminal, build and start the frontend. The built version opens faster than `npm run dev`:

   ```powershell
   cd C:\dev\flexicredit\frontend
   npm run build
   npm run preview
   ```

5. Open http://127.0.0.1:8000/api/v1/health/database (it should say `connected`), then http://localhost:5173.
6. Open each app once so the first screen is ready. For the Worker App, narrow the window or use the browser's phone view (F12).

## 2. Choose a profile

On the entry screen, type the id under "Demo profile" and press **Open app**. The Lender Dashboard lists everyone under Applicants.
Each worker's app opens in their own language: **Ravi's opens in Hindi**. Change it with the menu at the top.

| Id | Shows | Average | Careful (P25) | Maximum EMI | Proposed | Outcome |
|---|---|---|---|---|---|---|
| `ravi` | Main story: two platforms and cash | ₹29,000 | ₹25,500 | ₹4,500 | ₹3,800 | Conditional |
| `meena` | Stable weekly earnings | ₹36,166.67 | ₹36,000 | ₹8,500 | ₹6,000 | Conditional |
| `arjun` | Highly irregular, one month without income | ₹34,000 | ₹16,500 | ₹0 | ₹5,000 | Outside capacity |
| `fatima` | Three platforms, less dependent on one | ₹29,500 | ₹27,875 | ₹10,875 | ₹5,000 | Conditional |
| `suresh` | Cash wages, recent loss of income, four alerts | ₹14,041.67 | ₹13,750 | ₹450 | ₹2,000 | Outside capacity |
| `kavita` | Seasonal peak over 24 months | ₹26,583.33 | ₹19,750 | ₹4,750 | ₹3,000 | Conditional |
| `imran` | Only 4 months of records | ₹25,500 | None | None | ₹3,000 | More data needed |

## 3. Worker App

Open `ravi`, then choose EN at the top.

| Step | Do | Expect | Say |
|---|---|---|---|
| Home | Point at the cards | Expenses ₹15,000, existing EMIs ₹3,500, most he could pay ₹4,500 | One place for what is normally scattered |
| Income | Open **Income** | Average ₹29,000, careful estimate ₹25,500, lowest ₹18,500, highest ₹41,500 | The average hides weak months; the careful figure does not |
| Readiness | Home → **See how this is worked out** | 25,500 − 15,000 − 3,500 − 2,500 = ₹4,500; planned ₹3,800 leaves ₹700 | Every step is visible |
| What if…? | **Simulator**: 20% lower income, 3 days without work, every month | Income ₹20,523.08, money left −₹1,776.92, most he could pay ₹0 | He sees the risk before borrowing. Nothing is saved |
| Planner | **Compare repayment options** | 12 months: ₹3,800 and ₹5,413.70 interest. 24 months: ₹2,124.69 and ₹10,806.26 interest | A lower EMI costs more overall |
| Insights | Open **Insights** | "Savings are low", cushion 26.4 of 100 | A reason and a next step, not just a warning |
| Language | Choose हि or म | The words change, the amounts do not | |

## 4. Lender Dashboard

Profile → **Choose another demo profile** → **Open dashboard** → Applicants → Ravi.

| Step | Expect | Say |
|---|---|---|
| Applicant profile | The same ₹29,000, ₹25,500 and ₹4,500 | One engine, two views |
| Income Intelligence | How P25 was calculated | No black box |
| Affordability Assessment | Maximum ₹4,500, proposed ₹3,800, headroom ₹700 | It supports the lender's decision and does not make one |
| Stress Testing | Normal +₹4,200, lean −₹2,800, severe −₹10,300 | A minus is a shortfall against the buffer, not a predicted default |
| Digital Twin | 20% lower, 3 days, **Lasting change**, Run simulation: the worker's figures again | Both sides see the same consequences |
| Explainability | Conditional, with data used, reasons and risks | Try it in Hindi or Marathi |
| Fairness Lab | 7 profiles checked, 0 changed | The job label alone does not change these results. This does not certify the system as unbiased |

**If there is time:** `imran` shows that the system says it does not know instead of guessing. `arjun` shows why a good average can still mean no room for an EMI.

## 5. Questions to expect

- *Is this connected to banks or Account Aggregator?* No. All feeds are simulated.
- *Does it approve loans?* No. It estimates and explains; the lender decides.
- *Is it secure?* Choosing a profile is not a sign-in. Real authentication is needed before any real data is used.
- *Who checked the translations?* Nobody professionally yet.

## 6. If something goes wrong

| Problem | Do |
|---|---|
| "The FlexiCredit service cannot be reached" | Start the backend again (step 3), then press **Try again** |
| 503, or the health check does not say `connected` | Start PostgreSQL in Windows Services, then reload |
| "Port 5173 is already in use" | A frontend is already running. Use it, or close its window |
| A profile has strange or extra assessments | Reset the demo data, below |
| The app opens on the wrong person or language | Close the browser tab and start again at http://localhost:5173 |

### Reset the demo data

This **deletes** the records and saved assessments of the seven synthetic profiles and creates them again. Other workers are not touched.
Give the database's name to confirm; without it, the command changes nothing. It refuses to run when `APP_ENV=production`.

```powershell
cd C:\dev\flexicredit\backend
.venv\Scripts\python scripts\demo_data.py --reset flexicredit
```

"Run assessment" in the Lender Dashboard saves a new assessment each time. The simulator, planner, stress test and Fairness Lab save nothing.
