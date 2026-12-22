# Karya Chat App — Production Readiness Audit & Fix Plan

> **Verdict:** **NOT YET PRODUCTION READY** — 7 critical production blockers were identified during a full-stack audit of `Backend/`, `Frontend/`, `docker-compose.yml`, and `.github/workflows/ci-cd.yml`.

---

## 1. Production Readiness Scorecard

| Category | Current Status | Findings |
| :--- | :--- | :--- |
| **Core Features & UI** | ✅ Ready | Auth, 1-to-1 & Group Chat, Media (Sharp + Cloudinary), WebRTC Calling + Call History, Midnight Aurora Glass UI all implemented. |
| **Automated Tests** | ✅ Ready | 17 Backend tests (5 suites) + 4 Frontend tests (2 suites) + Vite production build passing. |
| **Docker Networking (`HOST`)** | 🔴 **Blocker** | `Backend/src/server.js` hardcodes `127.0.0.1`, blocking Nginx/Docker bridge traffic (`http://backend:5001`). |
| **Reverse Proxy & Cookies** | 🔴 **Blocker** | Missing `app.set('trust proxy', 1)` for `express-rate-limit` + `Secure` cookie breaks over local HTTP Docker (`http://localhost:80`). |
| **Production DB Guard** | 🔴 **Blocker** | `db.js` falls back to `mongodb-memory-server` (`devDependency`) instead of failing fast when `MONGO_URI` fails in production. |
| **Secrets & Repo Hygiene** | 🔴 **Blocker** | Missing root `.gitignore` and `Backend/.dockerignore` / `Frontend/.dockerignore` (risks leaking `Backend/.env` and bloating Docker builds). |
| **Lockfile Sync (`npm ci`)** | 🔴 **Blocker** | `Backend/package.json` has `bullmq` & `ioredis` added, so `Backend/package-lock.json` must be synced before `npm ci` in Docker/CI. |
| **Graceful Shutdown & Health** | 🟡 **Warning** | `server.js` lacks `SIGTERM`/`SIGINT` cleanup; `backend` in `docker-compose.yml` needs a `/api/health` healthcheck. |
| **CORS & Multi-Origin** | 🟡 **Warning** | `CLIENT_URL` only supports a single string instead of comma-separated origins + `jwt.js` should reject weak/missing secrets in production. |

---

## 2. Detailed Remediation Plan (7 Actionable Steps)

### Step 1: Fix Docker Host Binding & Trust Proxy (`Backend/src/server.js`)
- Add `app.set('trust proxy', 1)` so `express-rate-limit` and `req.ip` read `X-Forwarded-For` accurately behind Nginx / Cloud Load Balancers.
- Bind to `process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')` so Docker containers (`backend:5001`) accept requests from Nginx (`frontend`) while keeping local Windows dev safe.
- Support comma-separated `CLIENT_URL` origins in both Express `cors` and Socket.IO `cors`.
- Add `SIGTERM` / `SIGINT` graceful shutdown (`server.close()`, `io.close()`, `mongoose.connection.close()`).

### Step 2: Fix Production Cookie Handling (`Backend/src/controllers/authController.js`)
- Use `COOKIE_SECURE=true` (or `process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false'`) so HTTPS deployments enforce `Secure` cookies while local HTTP Docker (`http://localhost:80`) still works cleanly.

### Step 3: Production Database Fail-Fast (`Backend/src/config/db.js`)
- In `NODE_ENV === 'production'`, throw and exit immediately if `MONGO_URI` fails to connect (never attempt to import `mongodb-memory-server`, which is excluded by `npm ci --only=production`).

### Step 4: Add `.gitignore` & `.dockerignore` Files
- Create root `.gitignore` ignoring `node_modules/`, `.env`, `dist/`, `uploads/`, and logs so secrets in `Backend/.env` are never committed to GitHub.
- Create `Backend/.dockerignore` and `Frontend/.dockerignore` excluding `node_modules/`, `.env`, `dist/`, and `tests/` for fast, secure Docker image builds.

### Step 5: Sync `Backend/package-lock.json`
- Run `npm install` in `Backend/` so `package-lock.json` matches `bullmq` and `ioredis` in `package.json`—ensuring `npm ci` passes in `Backend/Dockerfile` and `.github/workflows/ci-cd.yml`.

### Step 6: Add Backend Healthcheck & Non-Root Docker User (`docker-compose.yml`, `Backend/Dockerfile`)
- Add a `/api/health` Docker `healthcheck` on `backend` in `docker-compose.yml` and set `frontend` `depends_on: backend: condition: service_healthy`.

### Step 7: Final Verification
- Run `Backend` tests (17 tests), `Frontend` tests (4 tests), `Frontend` Vite build, `docker compose config --quiet`, and verify `npm ci` lockfile consistency.
