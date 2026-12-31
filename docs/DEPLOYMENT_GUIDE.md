# Deployment guide

How to host the FlexiCredit demonstration for ₹0 a month on **Vercel Hobby** (website), **Render Free** (API) and **Neon Free** (database).

> **Status, 31 December 2026:** the prototype is deployed on Vercel, Render and Neon, including My Repayments and Payment Review. The team tested the repayment
> workflow by hand on the hosted site with demo data. The section [Adding My Repayments to the running site](#adding-my-repayments-to-the-running-site) is kept as a
> record of that update, and as a pattern for the next migration.

> **Synthetic data only.** The site is protected by one shared demonstration passcode. That is **not production authentication**: everybody who has it
> can choose any role or worker id, and can save assessments and add records. There is no live bank, Account Aggregator or credit bureau connection.

## Parts

```
browser ──https──> Vercel    frontend/dist, public files without any secret
   │
   └────https────> Render    FastAPI: passcode, then role rules, then calculations
                     │
                     └─TLS─> Neon   PostgreSQL, seven synthetic profiles
```

| File | Purpose |
|---|---|
| `render.yaml` | Render service: free plan, Python 3.13.5, build and start commands, health check |
| `frontend/vercel.json` | Vercel build, reloading of any address, security headers, caching |
| `backend/constraints.txt` | The exact library versions that were tested |
| `backend/app/core/access.py` | The passcode check |
| `frontend/src/AccessGate.tsx` | The demo-access screen |

## Free limits (read on 27 December 2026; check again before you sign up)

| Service | Limits that matter here |
|---|---|
| Vercel Hobby | 100 GB of traffic a month. Meant for personal, non-commercial use: check that the hackathon fits its terms. The GitHub repository must belong to your own account, not an organisation |
| Render Free | Sleeps after 15 minutes without visitors, and takes **about a minute** to wake. 750 hours a month, 512 MB of memory, 0.1 of a processor, 5 GB of outgoing traffic. No permanent disk |
| Neon Free | 1 GB per project. 100 compute hours a month, so it sleeps after 5 minutes. 5 GB of outgoing traffic. History for 6 hours only |

**If any of them asks for a card, a paid plan or a trial, stop.** Do not add payment details.

## Settings

| Where | Variable | Value | Secret? |
|---|---|---|---|
| Render | `DATABASE_URL` | Restricted role, see step 1 | **Yes** |
| Render | `DEMO_ACCESS_TOKEN` | The passcode: at least 16 characters, no spaces | **Yes** |
| Render | `CORS_ORIGINS` | Exact website address, such as `https://YOUR-SITE.vercel.app`. No `*`, no `/` at the end | No |
| Render | `APP_ENV`, `LOG_LEVEL`, `DB_CONNECT_TIMEOUT_SECONDS`, `PYTHON_VERSION` | Filled in by `render.yaml` | No |
| Vercel | `VITE_API_BASE_URL` | Render address, such as `https://YOUR-API.onrender.com`. Without `/api/v1` and without `/` at the end | No |
| Vercel | `VITE_DEMO_WORKER_ID` | `ravi` | No |
| Vercel | `VITE_DEMO_ACCESS_GATE` | `true` | No |

Type secrets only into Render's dashboard. Never put them in Git, a chat, a screenshot, or any variable starting with `VITE_`: those are built into public files.

With `APP_ENV=production` the backend refuses to start without a passcode, or if `CORS_ORIGINS` is not a list of exact https addresses. API documentation
pages are switched off.

## Setting it up

First merge the pull request, so that `main` contains these files. The commands are for Windows PowerShell.

### 1. Neon: create the database

1. Sign up at https://neon.com with the Free plan. Create **one** project: name `flexicredit-demo`, PostgreSQL **19**, region **AWS Asia Pacific (Singapore)**.
   There is no region in India.
2. Create a database called `flexicredit`.
3. Press **Connect**, choose that database and its owner role, and **turn connection pooling off**. Copy the connection string. It contains a password.
4. Create the tables and the seven profiles from your own computer. The first line asks for the string, so it is not kept in the command history:

   ```powershell
   cd C:\dev\flexicredit\backend
   .venv\Scripts\Activate.ps1
   $env:APP_ENV = "development"
   $env:DB_CONNECT_TIMEOUT_SECONDS = "15"
   $env:PGSSLROOTCERT = python -m certifi
   $env:DATABASE_URL = (Read-Host "Neon owner connection string") -replace '^postgres(ql)?://', 'postgresql+psycopg://' -replace 'sslmode=require', 'sslmode=verify-full'
   ```

   Check that you are pointing at Neon, and at an empty database, before changing anything. It must print an address ending in `neon.tech`, then `[]`:

   ```powershell
   python -c "from sqlalchemy import inspect; from app.db.session import get_engine as e; print(e().url.host, e().url.database); print(inspect(e()).get_table_names())"
   ```

   If it prints table names, stop: the database is already in use. Otherwise:

   ```powershell
   alembic upgrade head
   python scripts/demo_data.py
   ```

   Expect `7 profiles added, 7 first assessments saved`. The demo command refuses to run when `APP_ENV` is `production`. That is intended, and the reason it is run here
   and not on Render.
5. Make a password for the restricted role. Run this and keep the result in your password manager:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

6. In Neon's **SQL Editor**, choose the `flexicredit` database, put that password in the first line, and run:

   ```sql
   CREATE ROLE flexicredit_app LOGIN PASSWORD 'PUT-THE-PASSWORD-HERE';
   GRANT CONNECT ON DATABASE flexicredit TO flexicredit_app;
   GRANT USAGE ON SCHEMA public TO flexicredit_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO flexicredit_app;
   REVOKE INSERT, UPDATE, DELETE ON alembic_version FROM flexicredit_app;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO flexicredit_app;
   ```

   This role can read and write rows. It cannot create, change or delete tables.
7. Put together the address for Render, using the same host as in point 3:

   ```
   postgresql+psycopg://flexicredit_app:PASSWORD@HOST/flexicredit?sslmode=verify-full&sslrootcert=/etc/ssl/certs/ca-certificates.crt
   ```

8. Close that PowerShell window. It still holds the owner's address.

### 2. Render: start the API

1. Make the passcode with the same command as in point 5 above, and keep it in your password manager.
2. Sign up at https://render.com. Connect GitHub and allow **only** the `FlexiCredit_QUADRA` repository.
3. Choose **New → Blueprint**, then the repository and the branch `main`. Check that it shows **one** web service on the **Free** plan and nothing else.
4. Fill in `DATABASE_URL`, `DEMO_ACCESS_TOKEN` and `CORS_ORIGINS`. For the last one, use the website address you plan to have. You will correct it in step 4 if it differs.
5. When it is live, open `https://YOUR-API.onrender.com/api/v1/health`. It should show `"environment":"production"`.
   `/api/v1/workers` and `/docs` must answer `access_denied`.

If you prefer **New → Web Service** to a Blueprint, copy the values from `render.yaml` by hand.

### 3. Vercel: publish the website

1. Sign up at https://vercel.com with the **Hobby** plan. Allow only this repository.
2. **Add New → Project**, choose the repository, and set **Root Directory** to `frontend`. The rest is read from `vercel.json`.
3. Add the three Vercel variables from the table for **Production**, then deploy.
4. Copy the website's address. It is free, so no domain needs to be bought.

### 4. Connect the two

1. In Render, set `CORS_ORIGINS` to the exact Vercel address, and save it with a deploy.
2. If you change `VITE_API_BASE_URL` later, **redeploy** on Vercel. The address is built into the files.

## Checking it

- [ ] `https://YOUR-SITE.vercel.app/lender/stress/ravi`, opened directly in a private window, asks for the passcode and shows no figures
- [ ] A wrong passcode is refused. The right one opens the stress page
- [ ] Reloading that page works
- [ ] The Lender Dashboard lists seven applicants
- [ ] Ravi: average ₹29,000, careful estimate ₹25,500, maximum EMI **₹4,500**, headroom ₹700
- [ ] Ravi's stress test: +₹4,200, −₹2,800 and −₹10,300
- [ ] Digital Twin, Repayment Planner, Fairness Lab and the Worker App open
- [ ] **Leave demo**, on the first page, asks for the passcode again

## On the day

- Open the site **two or three minutes early** so Render and Neon are awake. The access screen explains the wait.
- Keep the local version ready as a backup. See [DEMO_GUIDE.md](DEMO_GUIDE.md).
- Do not use a "keep alive" service. It would use up the free hours.
- Give the passcode to people directly. To change it, edit `DEMO_ACCESS_TOKEN` in Render and deploy: old passcodes stop at once.

## If something goes wrong

| What you see | Likely cause |
|---|---|
| "The demo service did not answer" | Render is still waking up. If it continues, `CORS_ORIGINS` or `VITE_API_BASE_URL` does not match exactly |
| It works on the main address, but not on a Vercel preview address | Intended. Only the exact address in `CORS_ORIGINS` is allowed |
| Render stops at start-up and names a setting | That setting is missing or not valid. Its value is never printed |
| Render: "root certificate file does not exist" | The certificate path differs from the one expected here. Find the right one. `sslmode=require` works meanwhile: it is encrypted, but does not check who answers |
| Render: "permission denied for table" | Run the `GRANT` lines again, in the `flexicredit` database |
| "The database is currently unavailable" | Neon is waking up, or its monthly hours are used up |
| Page not found after a reload | Root Directory is not `frontend`, so `vercel.json` was not used |

## Updating and going back

- **Update.** Vercel publishes each push to `main` by itself. Render waits for **Manual Deploy**, so that a push cannot restart the API during a demonstration.
- **Go back.** Vercel: open an earlier deployment and choose **Instant Rollback**. Render: open **Events** and choose **Rollback** on an earlier deploy.
- **A new migration.** Back up first, run `alembic upgrade head` from your computer as the owner, and give the restricted role its rights on new tables. Only then deploy. Render also runs
  this command when it starts, but only as a check: its role cannot change tables. Never use `alembic downgrade` to go back, because it deletes tables.
- **Backup**, with the owner's connection string as Neon shows it. Keep the file outside the project:

  ```powershell
  & "C:\Program Files\PostgreSQL\19\bin\pg_dump.exe" -Fc --no-owner -f "C:\dev\flexicredit-backups\neon-demo.dump" (Read-Host "Neon owner connection string")
  ```

- **Reset the profiles.** First check the address and make a backup, as above. Then, with the owner's address set as in step 1: `python scripts/demo_data.py --reset flexicredit`.

## Adding My Repayments to the running site

*Already done on the team's site. Follow it only for a copy that is still on migration `0001`.*

> **Warning: the Neon migration (step 3) and the Render deployment (step 4) belong together.** Once Neon is migrated, the old API cannot restart. If the new API
> starts first with the restricted role, it cannot start either, because that role cannot create tables.

Migration `0002` adds three tables and changes no existing one. No setting changes, and it stays free. Do these steps together, not during a demonstration:
Vercel publishes at the merge, so until step 4 only the two new screens show an error. Everything else keeps working.

1. **Back up** Neon with the command above.
2. **Merge** the pull request. Vercel publishes `main` by itself.
3. **Migrate Neon** from your computer, on the updated `main`. The third command asks for the owner's address, in the form used in step 1 of the setup
   (starting with `postgresql+psycopg://`), so that it is not kept in the command history:

   ```powershell
   cd C:\dev\flexicredit\backend; git switch main; git pull
   ```

   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt -c constraints.txt
   ```

   ```powershell
   $env:DATABASE_URL = Read-Host "Neon owner address"
   ```

   ```powershell
   .\.venv\Scripts\alembic.exe upgrade head
   ```

   ```powershell
   .\.venv\Scripts\alembic.exe current
   ```

   The last command must print `0002 (head)`. Then clear the address:

   ```powershell
   Remove-Item Env:DATABASE_URL
   ```

   The migration gives `flexicredit_app` its rights itself. Do **not** run the `GRANT` lines from the setup again: they would let the API rewrite the review history.
4. **Render, straight away:** Manual Deploy → **Deploy latest commit**. Between steps 3 and 4 the old API cannot restart, for example after sleeping,
   because it does not know migration `0002`.
5. **Check** on the live site: open Ravi and compare his maximum EMI (₹4,500), add a repayment with a sample image, reload, open it in Payment Review and reject it.
   Render's log shows no error.

**Going back.** Vercel: Instant Rollback. Render: a rollback alone fails with "Can't locate revision identified by '0002'". First set the Start Command to
`uvicorn app.main:create_app --factory --host 0.0.0.0 --port $PORT --proxy-headers`, then roll back. The old version works with the new tables in place (tested
locally). Do not downgrade: that deletes the reported repayments.

## After the event

1. Vercel: Project → Settings → **Delete Project**.
2. Render: Service → Settings → **Delete Web Service**, then delete the Blueprint.
3. Neon: Project → Settings → **Delete**. This also removes both database passwords.
4. GitHub: Settings → Applications. Remove Vercel's, Render's and Neon's access.

## Incompatibilities found in the design, and how they were handled

| Found | Handled by |
|---|---|
| The API believes the role written in a header, with no sign-in | Shared passcode, checked by the backend for everything except the basic health check |
| `/docs`, `/redoc` and the API description were public | Off in production |
| A refused request or a browser's permission check could be blocked by CORS | The passcode check runs inside the CORS layer |
| The website gave up after 20 seconds, but Render needs about 60 to wake | 90 seconds when hosted, with an explanation on screen |
| Render Free has no separate step for migrations | Run beforehand by the owner. At start-up it is only a check |
| The demo data command refuses to run in production | Kept. Run from a trusted computer |
| Render's default Python is newer than the tested one, and library versions were only minimums | Python 3.13.5 and `constraints.txt` |
| 512 MB of memory | Measured at about 130 MB on Windows for one user. Not yet measured on Render |
| Checking the database's health would keep Neon awake | Render checks only `/api/v1/health` |
| Start-up errors could print a password | Values are hidden |

## Needed before real use

| Area | What is missing |
|---|---|
| Sign-in | Real authentication for workers and lenders. The backend must take the role and worker id from a verified session, not from headers (`backend/app/api/deps.py`) |
| Access | Which lender may see which applicant, with the worker's recorded and revocable consent |
| Personal data | Encryption, retention and deletion rules, access logs, and a review under India's data protection law |
| API | Rate limits, including on wrong passcodes, and size limits for every request (today only for receipts) |
| Reported repayments | Reviewers' real identities, confirmation from a payment provider, and rules for how long receipts are kept |
| Data sources | Real Account Aggregator and bank connections. Today's feeds are simulated |
| Model | Calibrating limits on real outcomes, and a wider fairness review |
| Operations | Monitoring, load testing and a security test |
| Speed | The backend recalculates each profile for every request. Fine for a demo; saving results would be needed for many users |
