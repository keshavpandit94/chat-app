# Karya Chat App — Real-World & Client Implementation Plan

This roadmap outlines the engineering, security, operational, and UX upgrades needed to transition **Karya Chat App** from a production-ready codebase into a fully operable, real-world client product.

> **Architectural Constraints Preserved:**
> - **Zero-Email Architecture:** No Nodemailer, SMTP, or email OTP flows. Security and recovery continue to rely on Argon2id + cryptographic Emergency Recovery Keys (and optional Authenticator TOTP 2FA).
> - **Midnight Aurora Glass UI:** All new UI surfaces (Admin Moderation, Notification Center, Retry Indicators, Screen Share controls) will follow the `#060913` `.aurora-bg`, `.glass-panel`, `.glass-card`, and `.glass-modal` design system with Lucide icons.

---

## Phase A — Infrastructure, Connectivity & Reliability (Must-Have for Live Users)

### A1. HTTPS / TLS Termination
Browsers block `navigator.mediaDevices.getUserMedia` (voice notes, audio calls, video calls) and `Secure` cookies on non-localhost HTTP origins.
- **Tasks:**
  1. Add a reverse-proxy service (e.g., Caddy or Nginx + Certbot) in `docker-compose.yml` or deployment proxy config to terminate TLS on port `443` and forward `/api` and `/socket.io` (with WebSocket `Upgrade` headers) to `backend` and static traffic to `frontend`.
  2. Set `COOKIE_SECURE=true` in production `.env` (already wired in `Backend/src/controllers/authController.js` via `COOKIE_OPTIONS`).
  3. Update `CORS_ORIGIN` and `VITE_API_BASE_URL` / `VITE_SOCKET_URL` to use `https://` and `wss://`.
- **Verification:** `getUserMedia` succeeds on the deployed domain; `refreshToken` cookie is set with `HttpOnly; Secure; SameSite=Lax`.

### A2. TURN Server (`coturn`) for Symmetric NAT / Mobile Networks
Currently, WebRTC calls (`Frontend/src/components/modals/CallOverlayModal.jsx`) fall back to public STUN only unless `VITE_TURN_URL` is configured (`Frontend/.env.example`). Real-world mobile carrier / corporate NAT users require a TURN relay.
- **Tasks:**
  1. Add a `coturn` service (or managed TURN provider such as Metered/Cloudflare Calls) to `docker-compose.yml` with ports `3478` (TCP/UDP) and `5349` (TLS).
  2. Configure `VITE_TURN_URL`, `VITE_TURN_USERNAME`, and `VITE_TURN_CREDENTIAL` in production build args / `.env`.
  3. Add an ICE connection state diagnostics fallback in `CallOverlayModal.jsx` so users see a clear `"Reconnecting..."` / `"Network restricted"` toast if ICE fails.
- **Verification:** Audio and video calls connect successfully when one peer is behind a symmetric NAT / mobile hotspot.

### A3. Observability, Error Tracking & Backups
- **Tasks:**
  1. Integrate Sentry (`@sentry/node` in `Backend/src/server.js`, `@sentry/react` in `Frontend/src/main.jsx`) gated by `SENTRY_DSN` env var.
  2. Configure uptime monitoring against `GET /api/health`.
  3. Enable automated daily snapshots & point-in-time recovery on MongoDB Atlas (or scheduled `mongodump` to encrypted S3/off-site storage).

---

## Phase B — Client Operations, Moderation & Security Hardening

### B1. Persisted Moderation & Safety Reports (`Report` Model + Admin API)
Currently, `POST /api/v1/users/report` in `Backend/src/routes/userRoutes.js` (lines 125–138) only logs `[REPORT FILED]` to `console.log` and does not persist reports.
- **Tasks:**
  1. Create `Backend/src/models/Report.js` with fields: `reporter` (ObjectId -> `User`), `targetId` (ObjectId), `targetType` (`'user' | 'group' | 'message'`), `reason`, `details`, `status` (`'open' | 'reviewing' | 'resolved' | 'dismissed'`), `reviewedBy`, `resolutionNote`, timestamps, and indexes on `{ status: 1, createdAt: -1 }`.
  2. Update `POST /api/v1/users/report` in `Backend/src/routes/userRoutes.js` to validate payload with Zod and persist to MongoDB `Report`.
  3. Add `role: { type: String, enum: ['user', 'admin'], default: 'user' }` and `isSuspended: { type: Boolean, default: false }` to `Backend/src/models/User.js`.
  4. Enforce `isSuspended` check in `authenticateToken` middleware (`Backend/src/middleware/auth.js`) and Socket.IO auth handshake.
  5. Create `Backend/src/routes/adminRoutes.js` (mounted at `/api/v1/admin`, protected by `requireAdmin` middleware):
     - `GET /reports` (paginated, filterable by `status`)
     - `PATCH /reports/:id` (update status / resolution note)
     - `PATCH /users/:id/suspend` (toggle `isSuspended` + revoke active sessions)
     - `GET /stats` (total users, active groups, open reports, messages count)
  6. Build `Frontend/src/pages/AdminDashboardPage.jsx` (accessible only when `user.role === 'admin'`) using the Midnight Aurora Glass aesthetic.
- **Verification:** Submitting a report creates a MongoDB `Report` document; admin can view, resolve, and suspend a reported account, immediately blocking new API/Socket requests.

### B2. Startup Secret Validation & Per-User Upload Quotas
- **Tasks:**
  1. Add a production startup guard in `Backend/src/server.js` that refuses to boot if `NODE_ENV === 'production'` and `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing or shorter than 32 characters.
  2. Add a dedicated per-user rate limiter on `POST /api/v1/media/upload` in `Backend/src/routes/mediaRoutes.js` to prevent Cloudinary storage/bandwidth abuse.

---

## Phase C — End-User Experience & Messaging Reliability

### C1. Dynamic Unread Title Badge & Web Push Notifications
- **Tasks:**
  1. Update `Frontend/src/pages/DashboardPage.jsx` (or global layout effect) to sync `document.title` with total unread count (e.g. `(3) Karya Chat`) when unread messages exist.
  2. Add a Service Worker (`Frontend/public/sw.js`) and Web Push subscription flow (`POST /api/v1/notifications/subscribe` with VAPID keys) so users receive desktop/mobile notifications when the tab is backgrounded or closed.

### C2. Offline Message Retry Queue & Clipboard/Drag-and-Drop Media
- **Tasks:**
  1. Add optimistic message states (`status: 'sending' | 'failed'`) in the chat state so messages sent during brief disconnects show a **Retry** button instead of disappearing.
  2. Add `onPaste` (image clipboard `Ctrl+V`) and `onDragOver` / `onDrop` handlers to the message composer area in `Frontend/src/pages/DashboardPage.jsx` so users can paste screenshots or drop files directly into the chat preview.

### C3. Notification Center & Group `@mentions`
- **Tasks:**
  1. Wire the existing Notification model/API to a dedicated Notification Center drawer/modal in the top/sidebar navigation (mark read, jump to conversation).
  2. Add `@username` autocomplete popover in group chats and highlight mentioned messages.

### C4. Installable PWA
- **Tasks:**
  1. Add `Frontend/public/manifest.webmanifest` (`name: "Karya Chat"`, `display: "standalone"`, `theme_color: "#060913"`, `background_color: "#060913"`) and app icons (`192x192`, `512x512`).
  2. Link the manifest in `Frontend/index.html` and register the service worker in `Frontend/src/main.jsx`.

---

## Phase D — Growth Features & Automated E2E Quality Assurance

### D1. Screen Sharing in Video Calls
- **Tasks:**
  1. Add a **Share Screen** button in `Frontend/src/components/modals/CallOverlayModal.jsx` using `navigator.mediaDevices.getDisplayMedia({ video: true })`.
  2. Replace the outgoing video `RTCRtpSender` track via `sender.replaceTrack(screenTrack)` and restore the camera track when sharing stops.

### D2. Optional Authenticator App 2FA (TOTP — Zero-Email)
- **Tasks:**
  1. Add `totpSecret` and `isTwoFactorEnabled` fields to `User.js` (using `otplib` + `qrcode`).
  2. Add setup/verify/disable endpoints under `/api/v1/auth/2fa/*` and a Security section in `SettingsPage.jsx`.
  3. Prompt for 6-digit TOTP code on `LoginPage.jsx` when `isTwoFactorEnabled` is true.

### D3. Playwright Dual-Browser E2E Suite in CI
- **Tasks:**
  1. Add Playwright (`@playwright/test`) tests covering: dual-context registration/login, 1-to-1 real-time messaging + read receipts, group creation + messaging, page refresh persistence, and reconnect recovery.
  2. Wire the Playwright job into `.github/workflows/ci-cd.yml` so every release candidate is end-to-end verified.

---

## Recommended Execution Order
1. **Sprint 1 (Go-Live Blockers):** Phase A1 (HTTPS) + Phase A2 (TURN) + Phase B2 (Secret guard & upload rate limit)
2. **Sprint 2 (Client Trust & Safety):** Phase B1 (`Report` persistence + Admin Moderation Dashboard) + Phase A3 (Sentry & Backups)
3. **Sprint 3 (User Retention & Polish):** Phase C1 (Title badge + Web Push) + Phase C2 (Retry queue + Drag/Drop/Paste) + Phase C4 (PWA)
4. **Sprint 4 (Differentiators & QA):** Phase C3 (`@mentions` & Notification Center) + Phase D1 (Screen Share) + Phase D2 (TOTP 2FA) + Phase D3 (Playwright E2E)
