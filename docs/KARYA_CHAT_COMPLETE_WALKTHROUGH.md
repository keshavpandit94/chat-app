# Karya Chat App — Complete Walkthrough, Architecture & Case Study

> **Single-Page Master Documentation** covering system architecture, how every feature works end-to-end, engineering case studies of real bugs solved, API & Socket.IO contracts, UI/UX design system, automated testing, and Docker/GitHub CI/CD deployment.

---

## 1. Executive Overview

**Karya Chat App** is a production-ready, full-stack real-time messaging platform inspired by WhatsApp, Telegram, and Discord. Built on the **MERN stack + Socket.IO** with a **Midnight Aurora Glass** frosted glassmorphism UI, it supports one-to-one direct chats, group chats with role-based administration, smart media compression vs. original HD delivery, voice notes, real-time delivery/read receipts, and zero-email cryptographic account recovery—architected cleanly to host **Phase 2 (Audio Calling)** and **Phase 3 (Video Calling)** without rewriting core systems.

```mermaid
flowchart TB
    Client["React 18 + Vite + Tailwind (Midnight Aurora Glass)"]
    Proxy["Vite Dev Proxy / Nginx Reverse Proxy"]
    API["Express.js REST API (/api/v1)"]
    WS["Socket.IO Real-Time Engine"]
    Presence["In-Memory Presence & Typing Tracker"]
    DB["MongoDB / Mongoose (Atlas + In-Memory Fallback)"]
    Media["Sharp Image Optimizer + Cloudinary / Local Uploads"]

    Client <-->|HTTPS + Cookies| Proxy
    Client <-->|WSS WebSocket| Proxy
    Proxy <--> API
    Proxy <--> WS
    WS <--> Presence
    API <--> DB
    WS <--> DB
    API <--> Media
```

---

## 2. Technology Stack & Folder Structure

### Technology Stack
- **Frontend:** React 18, Vite 6, Tailwind CSS, Redux Toolkit, React Router DOM, TanStack Query, Axios, Socket.IO Client, React Hook Form, Zod, Lucide React, React Hot Toast, Web Audio API (`soundEffects.js`), HTML5 Canvas (`confetti.js`).
- **Backend:** Node.js (ES Modules), Express.js, Mongoose (MongoDB), Socket.IO, Argon2id (`argon2`), JWT (`jsonwebtoken`), Zod, Helmet, Express Rate Limit, Multer, Sharp (`sharp`), Cloudinary (`cloudinary`).
- **Testing & CI/CD:** Vitest, React Testing Library, Supertest, Socket.IO Client, MongoDB Memory Server, Docker, Docker Compose, Nginx, GitHub Actions.

### Complete Project Structure
```text
Code/
├── .github/workflows/ci-cd.yml          # GitHub Actions CI/CD (Redis service, Backend/Frontend tests, GHCR Docker push)
├── docker-compose.yml                   # Full-stack orchestration (redis, backend, bullmq worker, frontend; external MONGO_URI)
├── Backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── src/
│   │   ├── server.js                    # Express + HTTP + Socket.IO server entry (port 5001)
│   │   ├── config/
│   │   │   ├── db.js                    # MongoDB Atlas/local with automatic In-Memory fallback
│   │   │   ├── redis.js                 # BullMQ-ready ioredis connection factory
│   │   │   └── cloudinary.js            # Lazy-configured Cloudinary v2 stream uploader
│   │   ├── controllers/authController.js
│   │   ├── middleware/                  # auth.js, validate.js, rateLimiter.js, upload.js, errorHandler.js
│   │   ├── models/                      # User.js, Conversation.js, Message.js, MessageReceipt.js, Session.js
│   │   ├── routes/                      # authRoutes.js, userRoutes.js, conversationRoutes.js, messageRoutes.js, mediaRoutes.js
│   │   ├── services/
│   │   │   ├── presenceService.js       # In-memory multi-device socket & typing tracker
│   │   │   └── queueService.js          # BullMQ background job producer (karya-tasks)
│   │   ├── workers/
│   │   │   └── mediaWorker.js           # BullMQ background worker (media:cleanup, notification:dispatch, audit:log)
│   │   ├── socket/socketServer.js       # Authenticated Socket.IO event handlers
│   │   └── utils/                       # crypto.js (Argon2id + Recovery Keys), jwt.js
│   └── tests/                           # crypto.test.js, auth.test.js, socket.test.js, messages_groups.test.js
└── Frontend/
    ├── Dockerfile
    ├── nginx.conf                       # Production SPA routing + /api, /socket.io, /uploads proxy
    ├── vite.config.js                   # Proxy to 127.0.0.1:5001 + manualChunks bundle splitting
    └── src/
        ├── App.jsx                      # Session restore, Protected routes, /join/:inviteCode
        ├── index.css                    # Midnight Aurora Glass CSS tokens & keyframe animations
        ├── pages/                       # LoginPage, RegisterPage, ResetPasswordPage, DashboardPage, JoinGroupPage
        ├── components/
        │   ├── chat/MessageBubble.jsx   # Left/Right bubbles, inline edit, delete options, reactions, hover bridge
        │   ├── drawers/ProfileDetailsDrawer.jsx  # User & Group profile, permissions, member CRUD, media gallery
        │   └── modals/                  # SettingsModal, GroupCreateModal, ForwardModal, ReportModal, MediaLightboxModal
        ├── services/                    # api.js (Axios + refresh interceptor), socket.js
        ├── store/slices/                # authSlice.js, chatSlice.js
        ├── utils/                       # soundEffects.js, confetti.js
        └── test/                        # auth.test.jsx, dashboard.test.jsx
```

---

## 3. How Every Core System Works

### A. Zero-Email Authentication & Cryptographic Recovery
- **No Nodemailer / No Email OTP:** Registration generates a cryptographically random 32-byte **Emergency Recovery Key** formatted in 8 blocks (`XXXX-XXXX-...`).
- **Hashing & Tokens:** Passwords and recovery keys are hashed with **Argon2id**. Access tokens (`15m`) are kept in memory (`window.__ACCESS_TOKEN__` + Redux), while Refresh tokens (`7d`) are stored in **HttpOnly, SameSite=Strict cookies** with rotation tracked in `Session.js`.
- **Password Reset:** Users reset passwords using their username/email + Emergency Recovery Key, which immediately invalidates the old key and issues a brand-new replacement key.
- **Session & Account Management:** Inside **Settings → Security & Devices**, users can inspect active browser sessions, revoke individual sessions, regenerate their recovery key, or permanently delete their account (verified with their Argon2id password, cleaning up sessions, receipts, and group memberships).

### B. Real-Time Messaging, Receipts & Offline Resilience
- **Optimistic UI Dispatch:** Sending a message immediately appends an optimistic bubble with a unique `clientTempId` to Redux (`chatSlice.js`), giving zero-latency feedback.
- **Dual-Channel Broadcast:** `socketServer.js` broadcasts `message:new` to both `conv:<conversationId>` (users actively viewing the chat) and `user:<participantId>` (users browsing other chats) + emits `conversation:updated` so sidebars and unread badges update live without page refresh.
- **REST Fallback:** If the WebSocket disconnects, `DashboardPage.jsx` shows a live **Reconnecting** banner and automatically falls back to `POST /api/v1/messages` so messages still deliver reliably.
- **Receipts & Idempotency:** Deduplicates via `clientTempId` and tracks `sent` (`✓`), `delivered` (`✓✓` gray), and `read` (`✓✓` cyan/blue) receipts in `MessageReceipt.js`.
- **Full Message Actions:** Reply quoting, message forwarding (`ForwardModal`), inline editing (`(edited)` badge), **Delete for Me** (any user) & **Delete for Everyone** (sender), emoji reactions with aggregated counters, sticky **Pinned Message** banner with smooth scroll-to-message, in-chat message search, and `before`-cursor pagination (`Load older messages`).

### C. Smart Media Pipeline (Pre-Send Preview, Auto-Compress vs. Original HD)
- **Instant Local Previews:** Selecting an image, video, audio, or document creates a local `URL.createObjectURL` preview immediately in the composer bar and inside the optimistic chat bubble with a frosted `Uploading...` overlay until Cloudinary/local storage returns the hosted URL.
- **⚡ Auto Compress (Default):** `mediaRoutes.js` runs **Sharp** on images (resizing within `1920×1920` and converting to high-efficiency **WebP** at `80%` quality) and applies `quality: 'auto:eco'` on Cloudinary videos to dramatically reduce MB size.
- **💎 Original Quality (HD):** Bypasses compression completely, preserving 100% of the original bytes and resolution while keeping the native `image` or `video` message type so it renders directly in `<img>` / `<video>` and [MediaLightboxModal.jsx](file:///g:/FullStackDevelopment/Chat-App/Code/Frontend/src/components/modals/MediaLightboxModal.jsx) (never downgraded to a generic document).

### D. Group Chat, Roles, Permissions & Invite Links
- **Member CRUD:** Group admins can add members, promote members to **Admin** (`Crown` badge), dismiss admins (`UserMinus`), or remove members (`UserX`) while protecting the original creator from demotion.
- **Permissions & Invites:** Admins can edit group name/description/avatar inline, toggle `membersCanSendMessages` and `membersCanAddOthers`, copy `/join/:inviteCode` links (handled by `JoinGroupPage.jsx`), or revoke & regenerate invite codes (`POST /api/v1/conversations/:id/invite/regenerate`).
- **Safety Controls:** Users can mute/archive chats, clear chat history, block/unblock contacts (enforced on both `POST /direct`, `POST /messages`, and `message:send`), or file safety reports (`ReportModal.jsx`).

### E. Midnight Aurora Glass UI, Sound Engine & Animations
- **Color Combination:** Deep space canvas (`#060913`) with cyan/indigo/violet radial aurora mesh (`.aurora-bg`), frosted `.glass-panel` / `.glass-card` / `.glass-modal` surfaces, electric cyan-to-indigo CTAs, and translucent indigo-violet sender bubbles vs. frosted slate receiver bubbles.
- **Procedural Web Audio (`soundEffects.js`):** Zero external audio files; synthesizes send pops, two-tone harmonic receive chimes, reaction pops, voice recording cues, and UI ticks via the browser Web Audio API with a dock mute/volume slider.
- **Canvas Particle Confetti (`confetti.js`):** 60fps HTML5 canvas confetti bursts on registration, recovery key generation, group creation, pinning, and celebratory emoji reactions.
- **Full Responsiveness:** `100dvh` viewport support, desktop left dock, mobile bottom navigation bar (auto-hidden inside active chats), tap-to-open mobile message action menus, and full-width mobile slide-over drawers.

---

## 4. Engineering Case Studies — Real Problems Solved

| Case Study | Root Cause Identified | Production Fix Implemented |
| :--- | :--- | :--- |
| **1. Cloudinary `Must supply api_key` (500 Error)** | In ES Modules, `import` statements hoist and execute *before* `dotenv.config()` runs in `server.js`. Top-level `cloudinary.config()` read `undefined` env vars. | Moved `cloudinary.config(...)` into `configureCloudinary()` invoked lazily inside `uploadToCloudinary()` in `Backend/src/config/cloudinary.js`. |
| **2. Socket.IO Test Timeout & Dropped Events** | `io.on('connection', async (socket) => ...)` awaited Redis/Mongo presence updates *before* registering `socket.on('conversation:join')`, dropping early client events. | Registered `socket.join` and all `socket.on(...)` handlers synchronously at connection start, running presence DB updates in a non-blocking async IIFE. |
| **3. Double-Toggle Pin Bug** | Frontend called `PATCH /messages/:id/pin` (toggling DB) and *also* emitted `socket.emit('message:pin')` (toggling DB a second time back to original state). | Made `PATCH /messages/:id/pin` the single DB mutation and broadcast `message:pin_updated` directly from the REST route. |
| **4. Hover Action Bar Unclickable (`-top-9` Dead-Zone)** | A gap between the bubble and `-top-9` triggered `mouseleave` on `.group` as the mouse moved up to click an icon. | Wrapped the bar in an overlap hover bridge (`bottom-[calc(100%-6px)] pb-2`) + added `pt-10` to the message stream so the bar never detaches or clips. |
| **5. Windows Port `5000` Conflict & IPv6 Proxy Error** | Port `5000` hit `EADDRINUSE :::5000`, and `localhost` resolved to IPv6 `::1` while Node listened on IPv4 `127.0.0.1`. | Switched Backend to `127.0.0.1:5001`, updated `server.proxy` + `preview.proxy` in `vite.config.js`, and routed `socket.js` through `window.location.origin`. |
| **6. Large Frontend Bundle (`> 500 kB` Warning)** | Monolithic `DashboardPage.jsx` (~2,750 lines) bundled all modals and drawers into one entry chunk (`568.83 kB`). | Split into modular components with `React.lazy()` + `manualChunks` (`vendor`, `state`, `realtime`, `icons`), cutting main entry chunk to `193.60 kB` (`51.74 kB` gzip). |

---

## 5. REST API & Socket.IO Reference

### REST API Endpoints (`/api/v1`)
- **Auth (`/auth`):** `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /reset-password-recovery`, `GET /me`, `GET /sessions`, `DELETE /sessions/:sessionId`, `POST /regenerate-recovery-key`
- **Users (`/users`):** `GET /check-username`, `GET /search?q=`, `PATCH /profile`, `POST /block/:targetUserId`, `POST /report`, `POST /regenerate-recovery-key`, `DELETE /account`
- **Conversations (`/conversations`):** `GET /`, `POST /direct`, `POST /group`, `PATCH /:id/group`, `POST /:id/members`, `DELETE /:id/members/:targetUserId`, `PATCH /:id/members/:targetUserId/role`, `PATCH /:id/archive`, `PATCH /:id/mute`, `POST /join/:inviteCode`, `POST /:id/invite/regenerate`, `DELETE /:id`, `DELETE /:id/clear`
- **Messages (`/messages`):** `POST /`, `GET /conversation/:id?before=`, `GET /conversation/:id/search?q=`, `GET /conversation/:id/media`, `PATCH /:id`, `DELETE /:id`, `PATCH /:id/pin`
- **Media (`/media`):** `POST /upload` (`quality`: `'compressed' | 'original'`, `isVoiceNote`)

### Socket.IO Events
- **Client → Server:** `conversation:join`, `conversation:leave`, `message:send`, `message:delivered`, `message:read`, `typing:start`, `typing:stop`, `message:reaction`, `presence:check`
- **Server → Client:** `presence:update`, `message:new`, `conversation:updated`, `message:delivered_receipt`, `message:read_receipt`, `typing:update`, `message:reaction_updated`, `message:pin_updated`, `message:edited`, `message:deleted`

---

## 6. Automated Test Coverage

| Suite | File | What Is Verified |
| :--- | :--- | :--- |
| **Backend Unit** | `Backend/tests/crypto.test.js` (3 tests) | Argon2id password hashing/verification, 8-block recovery key generation & verification, JWT signing/verification. |
| **Backend Integration** | `Backend/tests/auth.test.js` (7 tests) | Zero-email registration, duplicate conflict `409`, login + HttpOnly cookies, `401` guard, recovery-key password reset. |
| **Backend Integration** | `Backend/tests/messages_groups.test.js` (4 tests) | Group creation, admin role promote/demote, invite regeneration & join, edit/search/single-toggle pin, blocking `403`, delete message (`me`/`everyone`), permanent account deletion. |
| **Backend Socket.IO** | `Backend/tests/socket.test.js` (2 tests) | Unauthenticated connection rejection, dual-client real-time message delivery & read receipt sync. |
| **Frontend Components** | `Frontend/src/test/auth.test.jsx` (2 tests) | `LoginPage` and `RegisterPage` rendering & branding. |
| **Frontend Components** | `Frontend/src/test/dashboard.test.jsx` (2 tests) | `MessageBubble` (pinned badge, edited flag, reaction count clicks) and `GroupCreateModal` rendering. |

---

## 7. Running Locally & Production Deployment

### Local Development
```powershell
# Terminal 1 — Backend (http://127.0.0.1:5001)
cd Backend
npm install
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd Frontend
npm install
npm run dev
```

### Run All Tests & Production Build
```powershell
# Backend (16 tests)
cd Backend ; npm test

# Frontend (4 tests + Vite production build)
cd Frontend ; npm test -- --run ; npm run build
```

### Docker Full-Stack Deployment (Redis + BullMQ Worker + External MongoDB)
```powershell
# Set MONGO_URI (e.g. MongoDB Atlas) in .env or shell, then start:
docker compose up -d --build
```
- **Frontend (Nginx):** `http://localhost:80` (proxies `/api/`, `/socket.io/`, and `/uploads/` to `backend:5001`)
- **Backend (Express + Socket.IO):** `http://localhost:5001`
- **BullMQ Worker (`worker`):** Runs `npm run worker` (`src/workers/mediaWorker.js`) connected to `redis://redis:6379`
- **Redis (`redis:7.2-alpine`):** `redis://redis:6379` with AOF persistence & healthcheck (used by BullMQ)
- **Database:** External `MONGO_URI` (MongoDB Atlas or managed MongoDB)
- **CI/CD:** Every push or PR to `main`/`master` triggers `.github/workflows/ci-cd.yml` (with a `redis:7.2-alpine` service container) to run all Backend tests, Frontend tests, Vite production build, `docker compose config --quiet`, and GHCR image builds/pushes.

---

## 8. Phase 2 & Phase 3 Readiness (Audio & Video Calling)
The current architecture requires **zero rewrites** for WebRTC calling:
1. `ChatHeader` and `ProfileDetailsDrawer` already expose `Phone` (Audio) and `VideoIcon` (Video) triggers.
2. `socketServer.js` already maintains authenticated `user:<userId>` private rooms and `presenceService.js` multi-device socket tracking—ready to relay WebRTC signaling events (`call:offer`, `call:answer`, `call:ice-candidate`, `call:hangup`).
