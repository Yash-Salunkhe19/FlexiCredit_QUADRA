# Deployment guide

A plan for hosting FlexiCredit. **Nothing has been deployed**, and these steps have only been tried on a development computer.

> **Do not put this version on the public internet with real data.** It has no sign-in. The backend believes the role and worker
> id written in two request headers, so anyone who can reach it can read or change every profile. Setting `APP_ENV=production`
> does **not** change that. There is also no live bank, Account Aggregator or credit bureau connection.

For a demonstration, host only synthetic data and put the whole site, API included, behind a private network or an access gateway
that requires sign-in.

## Parts

```
browser ── https ──> web server ─┬─ /            static files from frontend/dist
                                 └─ /api/v1/...  FastAPI (uvicorn) ──> PostgreSQL, private network only
```

One address for both is simplest: the browser then needs no cross-origin permission.

## Settings

| Where | Variable | Value |
|---|---|---|
| Backend | `DATABASE_URL` | `postgresql+psycopg://USER:PASSWORD@HOST:5432/flexicredit`, with `?sslmode=verify-full` if the database is on another computer (it needs the provider's root certificate). Percent-encode special characters in the password |
| Backend | `APP_ENV` | `production`. Shown by the health check, and stops the demo data command |
| Backend | `LOG_LEVEL` | `INFO` |
| Backend | `DB_CONNECT_TIMEOUT_SECONDS` | `3`, or more for a distant database |
| Backend | `CORS_ORIGINS` | The exact frontend address, such as `https://demo.example.org`. Never `*`. Not used when both share one address |
| Frontend, **when building** | `VITE_API_BASE_URL` | The address of the backend without `/api/v1`, such as `https://demo.example.org` |
| Frontend, when building | `VITE_DEMO_WORKER_ID` | The profile offered first, `ravi` |

Keep `DATABASE_URL` in the host's secret store, never in Git. Frontend variables are built into public files, so never put a secret there.

## Steps

1. **Database.** Create an empty PostgreSQL database. The project is tested on version 19. Use one user for migrations and another for the API
   that may only read and write rows. Turn on automatic backups and try restoring one.
2. **Backend.** Python 3.13:

   ```
   pip install -r requirements.txt
   alembic upgrade head
   uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000 --proxy-headers
   ```

   Run migrations once per release, before the new version starts. Load the synthetic profiles with `python scripts/demo_data.py`
   while `APP_ENV` is not yet `production`. `requirements.txt` gives minimum versions; save the output of `pip freeze` with each release so it can be
   repeated exactly.
3. **Frontend.** Node.js 26:

   ```
   npm ci
   npm run build
   ```

   Publish `frontend/dist`. Send every address that is not a file to `index.html`, or reloading `/lender/stress/ravi` will fail.
4. **Web server.** Use HTTPS only. Send `/api/` to the backend. Cache `/assets/` for a long time, because file names change with their content, but
   not `index.html`. An outline for nginx, not yet tried:

   ```nginx
   location /api/    { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; }
   location /assets/ { root /srv/flexicredit; add_header Cache-Control "public, max-age=31536000, immutable"; }
   location /        { root /srv/flexicredit; try_files $uri /index.html; add_header Cache-Control "no-cache"; }
   ```

5. **Check.**
   - `GET /api/v1/health`: the service is running, and shows the environment.
   - `GET /api/v1/health/database`: the database answers. It returns 503 when it does not.
   - Open the site and follow `DEMO_GUIDE.md`. Ravi's maximum EMI must be ₹4,500.
6. **Going back.** Keep the previous `dist` folder and backend version. Restore the database backup if a migration must be undone:
   `alembic downgrade` deletes tables.

## Needed before real use

| Area | What is missing |
|---|---|
| Sign-in | Real authentication for workers and lenders. The backend must take the role and worker id from a verified session, not from headers (`backend/app/api/deps.py`) |
| Access | Which lender may see which applicant, with the worker's recorded and revocable consent |
| Personal data | Encryption, retention and deletion rules, access logs, and a review under India's data protection law |
| API | Rate limits, request size limits, and hiding `/docs` from the public |
| Data sources | Real Account Aggregator and bank connections. Today's feeds are simulated |
| Model | Calibrating limits on real outcomes, and a wider fairness review |
| Operations | Monitoring, load testing and a security test |
| Speed | The backend recalculates each profile for every request. Fine for a demo; saving results would be needed for many users |

## Decisions for the team

Nothing below has been started, and each needs approval: where to host and the cost, who may open the demonstration, which address to use, and
who holds the database password.
