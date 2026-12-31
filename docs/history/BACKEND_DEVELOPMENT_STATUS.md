# Backend development status

> **Historical, 29 December 2026.** Repayment reporting has since been merged and deployed. For the current state see the [README](../../README.md) and the
> [verification report](../FINAL_SYSTEM_VERIFICATION_REPORT.md).

Last updated: 29 December 2026. All planned backend phases are complete.

| Phase | Implemented | Tests | Verified |
|---|---|---:|---|
| 1 Foundation | App, configuration, errors, logging, health, migrations | 7 | Yes |
| 2 Data foundation | 10 tables, 7 synthetic profiles, worker APIs, demo access | 19 | Yes |
| 3 Cleaning | Duplicates, refunds, reversals, transfers, loans, quality | 16 | Yes |
| 4 Income | Average, P25, volatility, gaps, dependency, seasons | 20 | Yes |
| 5 Affordability | Agreed formula, EMI comparison | 21 | Yes |
| 6 Stress | Three scenarios, average-income baseline | 15 | Yes |
| 7 Assessment | Saved snapshots, explanations, recommendations | 33 | Yes |
| 8A Digital Twin | One-month and lasting what-ifs | 15 | Yes |
| 8B Shock Detector | Five rules with severity | 13 | Yes |
| 8C Repayment | Durations, instalments, due dates | 11 | Yes |
| 8D Fairness | Category-label check through the real pipeline | 5 | Yes |
| 8E Resilience | Documented 0-100 indicator | 8 | Yes |
| 8F Languages | English, Hindi, Marathi | 12 | Yes |
| Demo data | Command to prepare or reset the synthetic profiles | 8 | Yes |
| Demo access | Shared passcode and stricter settings for a hosted demonstration | 32 | Yes |
| Reported repayments | Three tables, receipts, lender review. On `feat/upi-repayment-evidence`, not deployed | 76 | Yes, locally |

**Latest full run:** 311 passed, 0 failed, 0 skipped: the 235 original tests and 76 new ones for reported repayments. Coverage was 99% (branches included) when the 195 tests of phases 1 to 8 were last measured.
Environment: Python 3.13, PostgreSQL 19, Windows 11.

Also checked on a running server: migrations up, down and up again; seeding twice; Ravi's figures over HTTP.

## Ravi, checked against the proposal

P25 25,500; maximum EMI 4,500; headroom 700; normal +4,200, lean -2,800, severe -10,300.

## Defects found by the regression cycle and fixed

- Equal amounts could be worded differently in explanations (inputs were not normalised to paise).
- Rounding residue added a false extra month to repayment schedules.

## Known issues

- Demo headers are not authentication.
- Hindi and Marathi wording has not been reviewed by fluent speakers.
- Not tested: load, simultaneous uploads of transactions, other operating systems, and reported repayments on the live site.

## Frontend

Both applications are complete; see `FRONTEND_DEVELOPMENT_STATUS.md`. They needed no change to the backend's calculations or endpoints.
