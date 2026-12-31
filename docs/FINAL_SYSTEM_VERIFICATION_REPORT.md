# Final System Verification Report

**FlexiCredit · INCURSION 2027 · FZ-4 Financial Inclusion · Team QUADRA**

> **Latest results:** see the [addendum of 31 December 2026](#addendum-31-december-2026). The sections before it are the original audit, kept unchanged as historical evidence.

## Verification Status Definitions

- **PASS:** Verified successfully with supporting evidence.
- **FAIL:** Verification failed.
- **WARNING:** Works with a documented limitation.
- **NOT TESTED:** Not checked or independently verified.

## Executive Summary

| Area | Status |
|---|---|
| Financial calculations | PASS — 409 recalculated values, 0 differences |
| Backend and API | PASS — 74 additional checks, 0 failures |
| Worker and Lender applications agree | PASS — 7 profiles |
| Screens and responsive widths | PASS — 3 minor display defects documented |
| Applicant controls | WARNING — Additional control sweep incomplete |
| Automated tests | PASS — 362 passed, 0 failed, 0 skipped |
| Demonstration data integrity | PASS — unchanged during original audit |
| Security | WARNING — Demo headers are not production authentication |
| Account Aggregator readiness | WARNING — AA-style synthetic data; no live AA integration |
| Performance | WARNING — Good measured response times overall; occasional system pauses observed during heavy testing |
| Demonstration readiness | PASS — Database persistence and cold-start process subsequently verified |

**Audit scope:** The original system audit was conducted on 27 December 2026 against commit `d5b9f07`. A subsequent update on 28 December 2026 resolved the database persistence issue. The current Android development branch also contains subsequent Android branding changes.

No application code was changed during the original system audit.

### Database Persistence Update — 28 December 2026

The original database persistence issue was resolved.

- The demonstration database was moved to a persistent data directory.
- Crash protection was enabled.
- All records were checked against the original data.
- The database, backend and website were successfully started together using the startup script.
- A cold start was tested.
- A complete physical laptop restart was not independently verified.

The original audit sections below retain their historical context where applicable.

---

## 1. Audit Date and Version

| Item | Result | Status |
|---|---|---|
| Original audit date | 27 December 2026 | PASS |
| Original audit baseline | `d5b9f07` | PASS |
| Current development branch | `feat/android-worker-apk` | PASS |
| Latest recorded commit | `d01eeff` — Android branding update | PASS |
| Original audit working tree | Clean | PASS |
| Original development phases | Phases 3, 4, 5 and 6–8 merged through pull requests 1–4 | PASS |

**Version distinction:** The original test results below belong to the audit baseline `d5b9f07`. The later Android branding commit `d01eeff` is not being represented as a complete system retest.

## 2. System Architecture and Data

FlexiCredit demonstrates financial intelligence using synthetic financial records structured in an Account Aggregator (AA)-inspired format.

The simulated records represent financial information such as:

- Income transactions.
- Multiple income sources.
- Payout history.
- Expenses and financial commitments.
- Monthly cash-flow patterns.
- Existing EMI obligations.

These records allow the application to demonstrate financial analysis and credit affordability assessment without requiring access to real bank accounts.

The system processes the financial information through its financial intelligence engine to generate explainable assessments and repayment recommendations.

**Integration limitation:** The current prototype does not connect to live Account Aggregator networks, Financial Information Providers (FIPs), or bank accounts. The AA-style data is synthetic and is used for demonstration.

## 3. Backend Verification

Data-changing checks were performed using a separate temporary database. The live backend received only requests that did not store data.

| Check | Status |
|---|---|
| Application startup, health and database health | PASS |
| Income, P25, variation, payout gaps, platform dependency and seasonal analysis | PASS |
| Affordability, stress testing, Digital Twin, repayment, resilience and alerts | PASS |
| Saved assessments with English, Hindi and Marathi explanations | PASS |
| 29 valid and invalid requests, including incorrect roles, missing records, invalid amounts, unknown fields, malformed JSON and duplicate IDs | PASS |
| Database unavailable: HTTP 503 in 3.1 seconds, without exposing connection details | PASS |
| 40 simulations, 10 at a time, producing identical answers | PASS |
| Assessment wording avoids unsupported approval, rejection or guarantee claims | PASS |

## 4. Database Verification

The audit used PostgreSQL 19.0 in read-only mode.

- Migration `0001` was the latest migration.
- All 10 foreign keys were valid.
- No orphaned rows were found.
- A database rule permits only synthetic workers.

Database records:

| Record type | Count |
|---|---:|
| Workers | 7 |
| Transactions | 844 |
| Income sources | 12 |
| Monthly summaries | 88 |
| Assessments | 23 |

Checksums were recorded before and after testing. All 11 tables had identical checksums, confirming that the audit did not alter the demonstration records.

Fatima has 17 saved assessments from development testing, while the other profiles have one each. This is harmless but makes her assessment list longer.

**Subsequent update:** The persistent database setup was successfully tested after the original audit.

## 5. Financial Calculation Verification

An independent script, sharing no calculation code with the application, read the stored transactions and recalculated all seven profiles.

**Result: 409 values recalculated, 0 differences.**

An initial run showed 11 differences for Ravi because the independent script included a payout marked as failed. The backend correctly excluded it.

### Ravi — Reference Calculation

| Financial figure | Expected | Backend | Status |
|---|---:|---:|---|
| Average monthly net income | ₹29,000 | ₹29,000 | PASS |
| P25 conservative income | ₹25,500 | ₹25,500 | PASS |
| Essential expenses | ₹15,000 | ₹15,000 | PASS |
| Existing EMI | ₹3,500 | ₹3,500 | PASS |
| Liquidity buffer | ₹2,500 | ₹2,500 | PASS |
| Maximum affordable EMI | ₹4,500 | ₹4,500 | PASS |
| Proposed EMI | ₹3,800 | ₹3,800 | PASS |
| Headroom | ₹700 | ₹700 | PASS |
| Normal stress result | +₹4,200 | +₹4,200 | PASS |
| Lean stress result | −₹2,800 | −₹2,800 | PASS |
| Severe stress result | −₹10,300 | −₹10,300 | PASS |

### Special Financial Scenarios

| Scenario | Expected result | Backend | Status |
|---|---|---|---|
| Nothing left over | Maximum EMI ₹0 | ₹0 | PASS |
| Income below commitments | Maximum EMI ₹0, shortfall ₹2,500 | Same | PASS |
| High expenses of ₹26,000 | ₹1,500 | ₹1,500 | PASS |
| Existing EMI of ₹9,000 | ₹3,500 | ₹3,500 | PASS |
| No income | No estimate | Same | PASS |
| Five months of history | No P25 and no estimate | Same | PASS |
| Spending without income in one month | Month counted as ₹0 | Same | PASS |
| Duplicate transactions across two feeds | Counted once | Same | PASS |
| Refunds and reversed payouts | Reversed in original month | Same | PASS |
| Self-transfers, loans, pending, failed and incomplete records | Excluded from income | Same | PASS |
| Two income sources | Both counted, 75% and 25% | Same | PASS |

Negative stress results are described as projected shortfalls against the required liquidity buffer. They are not independently treated as missed payments or defaults.

## 6. Lender Dashboard Verification

| Check | Status |
|---|---|
| All 10 screens load live data for tested profiles | PASS |
| Controls on 9 of the 10 screens responded correctly | PASS |
| Applicants search, no-match messages and filters | PASS, with an incomplete additional control sweep |
| Line and bar chart tooltips | PASS |
| Ring charts without tooltips; amounts remain available in legends | WARNING |
| Loading, failure and retry handling | PASS |
| Applicant switching, including late responses | PASS |
| Insufficient history for Imran does not generate invented figures | PASS |

## 7. Worker Application Verification

| Check | Status |
|---|---|
| All 7 screens load live data | PASS |
| Controls on all 7 screens | PASS |
| Loading, failure and recovery on Home, Income, Readiness and Simulator | PASS |
| English, Hindi and Marathi displayed with identical financial amounts | PASS |
| Only the selected worker ID is sent; 267 requests monitored | PASS |
| Hindi and Marathi reviewed by fluent speakers | NOT TESTED |
| Some calculation notes appear only in English and are labelled accordingly | WARNING |

## 8. Innovation Feature Verification

| Feature | Verification evidence | Status |
|---|---|---|
| Financial Digital Twin | Lower income, work gaps, unexpected expenses, reduced platform payouts and combined scenarios matched independent results | PASS |
| Emergency Shock Detector | Income reductions of 25% and 50%, expenses increasing by 40%, missing payouts and low savings produced documented severity levels | PASS |
| Adaptive Repayment Planner | EMI, interest, suggested duration and suggested payment day matched independent results | PASS |
| Fairness Lab | Seven profiles across four job labels produced zero differences in the tested comparison | PASS |

The Fairness Lab's limited checks do not certify the system as unbiased.

## 9. Worker and Lender Consistency

All seven profiles were opened in both applications and compared across:

- Income and P25.
- Expenses and existing EMIs.
- Liquidity buffer.
- Maximum affordable EMI and headroom.
- Resilience and stress testing.
- Repayment recommendations.
- Three identical what-if scenarios.

**167 of 169 comparisons matched directly.**

The remaining two differences concerned repayment duration presentation for Arjun and Suresh, not calculation errors. When no repayment duration fits, the lender displays "None fits"; the worker sees the same warning and the currently selected 24-month option is marked as over the limit.

## 10. API and Access-Control Verification

| Check | Status |
|---|---|
| Worker cannot access another worker's data: 14 views and 6 actions | PASS |
| Worker cannot list applicants, create workers or access Fairness Lab | PASS |
| Another worker's assessment is treated like a missing assessment | PASS |
| Requests from unknown websites receive no cross-origin permission | PASS |
| Slow, failed, cancelled and repeated requests | PASS |
| Tests use a separate database and remove it afterwards | PASS |

**Security limitation:** The current demo headers are not production authentication. Anyone who can reach the backend may be able to claim another worker ID. Production deployment requires real authentication and access-control enforcement.

## 11. Responsive Screen Verification

A total of 228 additional checks covered Suresh, Arjun and Imran across screen widths of:

- 360 px
- 375 px
- 390 px
- 768 px
- 1366 px
- 1440 px

Regular tests also covered Ravi.

Screenshots were inspected. No sideways scrolling, clipped amounts, overlapping cards or broken navigation were found.

Three minor display defects were identified and documented in Section 17.

**Result: PASS with documented minor defects.**

## 12. Accessibility Verification

| Check | Status |
|---|---|
| Automated axe audit across both applications, three languages, phone and desktop | PASS |
| Keyboard navigation and focus indicators | PASS |
| Menu focus and page titles | PASS |
| Slider values and error messages | PASS |
| Dashboard not-found page lacks a main heading | WARNING |
| Testing with real screen readers or people with disabilities | NOT TESTED |

## 13. Performance Verification

Measurements were collected on the development laptop using a production build and a single user.

| Screen | Median first load |
|---|---:|
| Entry | 0.47 s |
| Lender Overview | 1.09 s |
| Applicant profile | 1.28 s |
| Income Intelligence | 1.17 s |
| Affordability | 1.05 s |
| Stress Testing | 1.12 s |
| Digital Twin | 1.13 s |
| Worker Home | 1.05 s |
| Switching applicant | 0.25 s |

Backend calculation medians:

| Operation | Median |
|---|---:|
| Applicant list | 14 ms |
| Worker profile | 30 ms |
| Income analytics | 41 ms |
| Affordability | 39 ms |
| Stress test | 45 ms |
| Digital Twin | 38 ms |
| Repayment options | 40 ms |
| Alerts | 35 ms |
| Fairness, all 7 profiles | 554 ms |

One alerts request took 6.3 seconds. The laptop experienced occasional pauses under heavy testing and had approximately 1 GB of 8 GB memory available. The exact cause was not established.

**Result: PASS, with a performance warning for occasional system pauses.** These measurements were collected on a development laptop with a single user and should not be interpreted as production-scale load-test results.

## 14. Automated Test Results

The following tests were run against the original audit baseline `d5b9f07`.

| Test suite | Expected | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Backend | 203 | 203 | 0 | 0 |
| Frontend unit | 22 | 22 | 0 | 0 |
| Browser, consistency, responsive and accessibility | 137 | 137 | 0 | 0 |
| TypeScript | Pass | Pass | 0 | 0 |
| Production build | Pass | Pass | 0 | 0 |

**Total automated tests: 362 passed, 0 failed, 0 skipped.**

Browser tests took approximately 10.9 minutes.

These results are historical audit evidence and are not represented as a complete rerun against the later Android branding commit.

## 15. Security and Data Authenticity

| Check | Status |
|---|---|
| No `.env` files, keys, tokens, database dumps or database folders found in the audited Git history | PASS |
| No personal data patterns found in the audited data: phone, Aadhaar, PAN or email | PASS |
| Repository access restricted to authorized users at audit time | PASS |
| Demo headers are not production authentication | WARNING |
| Synthetic financial records used for demonstration | PASS |
| AA-style data format represents simulated financial information | PASS |
| Live Account Aggregator ecosystem integration | NOT IMPLEMENTED |
| Live bank-account connectivity | NOT IMPLEMENTED |
| Production-grade authentication and access rules | NOT IMPLEMENTED |

**Data authenticity disclosure:**

FlexiCredit uses synthetic financial records structured in an Account Aggregator (AA)-inspired format. These records simulate income, transactions and cash-flow information to demonstrate the platform's financial intelligence.

The current prototype does not retrieve verified financial information from real bank accounts or live Account Aggregator networks. Live integration and production-grade authentication are future integration requirements.

## 16. Demonstration Readiness

| Check | Status |
|---|---|
| Worker and Lender applications load in the local demonstration environment | PASS |
| Backend API documentation is accessible locally | PASS |
| Persistent database setup | PASS — subsequent update |
| Database, backend and website cold-start process | PASS — subsequent update |
| Full physical laptop restart independently verified | NOT TESTED |

The original database persistence issue has been resolved. The subsequent cold-start test confirmed that the startup process could start the database, backend and website together.

## 17. Remaining Minor Defects and Limitations

| # | Severity | Location | Description |
|---|---|---|---|
| 1 | Resolved | Local demonstration database | Original temporary database location and manual startup issue resolved by moving the database to persistent storage and testing the startup process. |
| 2 | Low | Repository documentation | `DEMO_VIDEO_SCRIPT.md` was absent from the original expected document list. The repository subsequently received an updated `README.md` and `DEMO_GUIDE.md`. |
| 3 | Low | `/lender/twin/suresh` | "Now" and "simulated" labels overlap when both amounts are long. |
| 4 | Low | `/lender/explainability/suresh`, 360–390 px | `−₹1,550` may break after the minus sign. |
| 5 | Low | `/lender/stress/imran` | Message says records are missing, although four months of records exist. The intended message is insufficient history. |
| 6 | Low | `/lender/applicants` | Test browser crashed twice after repeated reloads with 32 test applicants. Not reproduced in 50 live-page loads or 37 test-copy loads. |

The remaining display and test-browser observations do not indicate a failure of the main Ravi demonstration workflow.

## 18. Demo Preparation Recommendations

1. Use the persistent database startup process and confirm that the local database, backend and website are running.
2. Close unnecessary heavy applications before recording.
3. Avoid running lengthy automated test suites immediately before the demonstration.
4. Select English for Ravi's Worker App if it initially opens in Hindi.
5. Use Ravi as the main demonstration profile because the documented display defects do not affect the main workflow.
6. Explain that the platform uses synthetic AA-style financial data to simulate real-world income and transaction information.
7. Clarify that live Account Aggregator and bank integration are not implemented yet.
8. Explain that the current prototype uses demo access, not production-grade authentication.
9. Do not present synthetic records as verified bank statements or real customer financial information.
10. Describe the financial calculations, stress simulations and repayment recommendations as working prototype capabilities demonstrated using simulated records.

---

## Final Assessment

FlexiCredit demonstrates an integrated financial intelligence prototype for users with irregular and multi-source income.

The original system audit established evidence for financial calculation accuracy, API behaviour, cross-application consistency, responsive screens, accessibility checks and automated test coverage.

The subsequent database persistence update improved local demonstration readiness. The Android branding changes were separately committed to the development branch.

The prototype's key differentiator is its use of AA-style synthetic financial information to demonstrate explainable affordability assessment, financial stress analysis, resilience evaluation and adaptive repayment recommendations.

**Current limitations remain:** no live Account Aggregator or bank connectivity, no production-grade authentication, limited accessibility validation with real users, occasional performance pauses under heavy testing, and several minor display defects.

These limitations are disclosed to distinguish demonstrated prototype functionality from future production integration requirements.

---

## Addendum: 31 December 2026

This addendum records checks made while the repository was prepared for submission. Application code was not changed. The code tested is commit `693a248`.
One browser test was corrected before the third full run, as described below.
Its results are separate from the audit above, and the totals should not be added together.

### Automated tests

| Suite | Passed | Failed | Status |
|---|---:|---:|---|
| Backend (16 files) | 311 of 311 | 0 | PASS |
| Frontend unit (8 files) | 65 of 65 | 0 | PASS |
| TypeScript | No errors | 0 | PASS |
| Browser, first full run | 147 of 151 | 4 | WARNING |
| Browser, second full run | 150 of 151 | 1 | WARNING |
| Browser, third full run, after the test correction | 151 of 151 | 0 | PASS |
| Hosted-demo passcode flow, local copy | 7 of 7 | 0 | PASS |
| Android web build in a desktop browser | 5 of 5 | 0 | PASS |

The first two full runs were **not completely clean**. The third, with one test corrected, passed completely (exit code 0, 8.4 minutes).

### Browser test failures and their causes

| Failure | What happened | Finding |
|---|---|---|
| First run: three tests in `phase2-applicants.spec.ts` and one in `phase4-screens.spec.ts` | Content did not appear within 15 seconds | Other heavy work was running on the same computer. Both files passed when run alone (10 of 10), and all four tests passed in the second full run. Overload is the likely cause, but was not proven |
| Second run: `phase6-consistency.spec.ts`, repayment options for `fatima` | The check on line 83 ran before the test had stored the second reply | Intermittent weakness in the test. The worker screen already showed the same suggested duration as the lender screen |

The second failure was examined further. The unchanged test was repeated 20 times: 18 passed, one failed on line 83 and one timed out while loading the first page.

**Correction.** The test now waits until each of the two replies has been read before it compares them. Every comparison is as strict as before, and only
`frontend/e2e/phase6-consistency.spec.ts` was changed. The corrected test then passed 40 of 40 repeated runs, and the third full run followed.
Page-load timeouts can still happen on a computer that is short of memory or processor time.

### Other checks

| Check | Result | Status |
|---|---|---|
| README setup in a fresh clone | Packages installed, tables created, 7 profiles and 844 transactions loaded. The API and the website started | PASS |
| README Android steps in the same clone | Debug APK built. It was not installed on a phone during these checks | PASS, build only |
| Hosted website and API health page | Both answered. The API took about 42 seconds to wake | PASS |
| Hosted repayment workflow | Tested by hand by the team with demo data. It does not prove bank settlement | PASS, manual |
| Signed Android release app | Installed and opened on a physical phone by the team. Not every feature was tested | PASS, limited |
| Secret scan | No credentials found by pattern search in the 41 commits reachable from the local and remote branches | PASS, limited |

**Not tested:** many users at once, the full browser suite against the hosted site, a penetration test, and screen readers with real users.
The secret scan cannot rule out secrets in unusual formats or in history that is no longer reachable.
