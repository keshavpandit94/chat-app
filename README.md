# Karya Chat App

A modern, production-ready real-time chat application featuring **1-to-1 & Group Messaging**, **Media Sharing**, **WebRTC Audio/Video Calls & Screen Sharing**, **Moderation & Admin Operations**, and **Midnight Aurora Glass** UI.

## Key Features

- **Authentication & Security (Zero-Email Architecture):**
  - Argon2id password hashing, JWT access/refresh token rotation in `HttpOnly` cookies, and active device/session management.
  - Cryptographic Emergency Recovery Key for password reset (no email/SMTP dependencies).
  - Optional RFC 6238 **Authenticator App 2FA (TOTP)**.
  - Helmet, CORS, Zod request validation, and per-user upload/API rate limiting.
- **Real-Time Messaging & Groups:**
  - Socket.IO + REST fallback with optimistic UI, offline retry queue, delivery/read receipts, typing indicators, and online presence.
  - Replies, forwarding, message editing, delete for me/everyone, emoji reactions, pinning, and message search.
  - Group creation, admin/moderator roles, invite links with regeneration, member management, and group media gallery.
- **Rich Media & UX:**
  - Cloudinary + local fallback storage with Sharp image optimization (`compressed` vs `original` quality toggle).
  - Voice messages, `Ctrl+V` clipboard image paste, drag-and-drop uploads, dynamic unread tab title badge, and installable PWA manifest.
- **WebRTC Calling:**
  - 1-to-1 audio & video calls, screen sharing (`getDisplayMedia`), call history (`CallLog`), and optional `coturn` TURN relay support.
- **Moderation & Admin Dashboard:**
  - Persisted safety reports (`POST /api/v1/users/report`), user suspension controls, and `/admin` operations dashboard (`AdminDashboardPage`).

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Redux Toolkit, React Router DOM, TanStack Query, Axios, Socket.IO Client, React Hook Form, Zod, Lucide React, React Hot Toast.
- **Backend:** Node.js (ESM), Express.js, MongoDB + Mongoose, Socket.IO, Redis + BullMQ (background media worker), Argon2id, JWT, Sharp, Cloudinary, Multer, Zod.
- **Infrastructure & CI:** Docker, Docker Compose (with `production` profile for Caddy TLS + `coturn` TURN), GitHub Actions.
- **Testing:** Vitest, Supertest, Socket.IO Client, MongoDB Memory Server, React Testing Library.

## Project Structure

```text
Code/
├── Backend/                  # Express API, Socket.IO server, BullMQ worker, Mongoose models & Vitest tests
├── Frontend/                 # React + Vite SPA, PWA assets, Midnight Aurora Glass UI & Vitest tests
├── docs/                     # Architecture, walkthrough, and implementation plan documentation
├── .github/workflows/        # CI/CD pipeline
├── Caddyfile                 # Reverse proxy TLS configuration for production profile
└── docker-compose.yml        # Redis, Backend, BullMQ Worker, Frontend, plus optional Caddy & Coturn
```

## Documentation

All detailed architecture, walkthroughs, and plans are located in [`docs/`](./docs):

- [Complete Walkthrough & Case Study](docs/KARYA_CHAT_COMPLETE_WALKTHROUGH.md)
- [WebRTC Calling Architecture Plan](docs/CALLING_ARCHITECTURE_PLAN.md)
- [Production Readiness Plan](docs/PRODUCTION_READINESS_PLAN.md)
- [Real-World & Client Implementation Plan](docs/REAL_WORLD_CLIENT_PLAN.md)

## Quick Start (Local Development)

### 1. Environment Setup
Copy the example environment files and configure your secrets:

```bash
# Backend/.env
PORT=5001
MONGO_URI=mongodb://127.0.0.1:27017/karya_chat
JWT_ACCESS_SECRET=your_32_plus_char_access_secret
JWT_REFRESH_SECRET=your_32_plus_char_refresh_secret
CLIENT_URL=http://localhost:5173
COOKIE_SECURE=false
```

```bash
# Frontend/.env
VITE_API_BASE_URL=/api/v1
VITE_SOCKET_URL=http://localhost:5001
```

### 2. Install & Run

```bash
# Backend
cd Backend
npm install
npm run dev

# Frontend (new terminal)
cd Frontend
npm install
npm run dev
```

## Docker Compose

Standard local/staging stack:

```bash
docker compose up -d --build
```

Production stack with **Caddy HTTPS** and **Coturn TURN** relay:

```bash
docker compose --profile production up -d --build
```

## Running Tests & Build Verification

```bash
# Backend unit & integration tests
npm --prefix Backend test

# Frontend unit tests
npm --prefix Frontend test

# Frontend production build
npm --prefix Frontend run build
```
