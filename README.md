# Universal E-Ticketing Platform

![CI Pipeline](https://github.com/E-Ticket-Team/E-Ticket/actions/workflows/ci.yml/badge.svg)

A full-stack web platform for discovering events, reserving and purchasing digital tickets (authenticated accounts, guest checkout, promo codes, and sold-out waitlists), processing payments (**ABA PayWay Checkout** + development Mock provider), issuing cryptographically signed QR passes with PNG export and ticket transfer, validating gate entry atomically, and managing events through dedicated Organizer, Gate Scanner, and Admin SaaS workspaces.

---

## Key Capabilities

- **Event Discovery, Waitlist & Publishing:** Public catalog with server-side pagination, search, category/status/date filtering, sorting, event detail views (`DRAFT` hidden from public callers), and sold-out tier waitlist signup (`POST /api/v1/events/:eventId/waitlist`).
- **Authentication & Role-Based Access Control (RBAC):**
  - Dual **HttpOnly session cookie** (`eticket_access_token`) + **JWT Bearer** authentication (`ADMIN`, `ORGANIZER`, `CUSTOMER`, `SCANNER`).
  - Public email/password registration restricted strictly to `CUSTOMER` and `ORGANIZER` (`ADMIN`/`SCANNER` cannot be self-assigned).
  - **Google OAuth 2.0 Sign-In** via Google Identity Services (`POST /api/v1/auth/google`), verified server-side with `google-auth-library`.
- **Guest & Authenticated Checkout, Promo Codes & Free Confirmation:**
  - Customers can reserve tickets while logged in or via **guest checkout** (`guestName`, `guestEmail`, optional `guestPhone`) using a high-entropy `guestToken` (stored as SHA-256 `guestTokenHash`).
  - **Promo Codes (`PromosModule`):** Percentage or fixed discounts (`DiscountType`) with max-use limits and expiry dates (`POST /api/v1/promos/validate`), plus instant `$0.00` order confirmation (`POST /api/v1/orders/:id/confirm-free`).
  - **Atomic Inventory Reservation:** Uses PostgreSQL `Serializable` transactions with conditional `updateMany` checks, integer minor-unit calculations (`money.util.ts`), and configurable reservation TTL (`ORDER_RESERVATION_MINUTES`, default 15 minutes) with single-release expiration guards.
- **Payments (ABA PayWay & Mock), Email Notifications & Signed QR Passes:**
  - **ABA PayWay Checkout (`PayWayService`):** Server-side checkout preparation (`POST /api/v1/payments/payway/prepare`), `checkout2-0.js` modal integration (`usePayWayPlugin`), and authoritative server-side `check-transaction-2` verification (`POST /api/v1/payments/payway/verify` and `/callback`) tracking `tranId` and `apv`.
  - Development `MockPaymentProvider` gated by `ALLOW_MOCK_PAYMENTS` in production, plus `WEBHOOK_SECRET`-signed payment webhooks.
  - Issues non-sequential `TKT-XXXXXX-XXXXXX` codes and HMAC-SHA256 signed `ETK1.<ticketCode>.<sig>` QR credentials (only SHA-256 `qrTokenHash` is persisted), with **PNG pass export** and **Ticket Transfer** (`POST /api/v1/tickets/:id/transfer`, rotating code & QR token).
  - **Transactional Emails (`NotificationsModule`):** Optional SMTP via `nodemailer` for order confirmations, ticket transfers, and waitlist alerts (logs safely in dev when SMTP is unset).
- **Atomic Gate Check-In:**
  - `POST /api/v1/tickets/validate` verifies event authorization (`EventScanner` assignment or event owner/admin), validates `ETK1.` credentials, and performs an atomic `updateMany({ where: { id, status: 'VALID' } })` transition to `USED` to block duplicate/concurrent scans (`409 Conflict`).
  - Continuous camera QR scanning (`BarcodeDetector` + `jsqr` fallback) plus manual entry.
- **Organizer Studio, Team Management & Admin Console:**
  - Organizer studio with gross/refunded/net revenue metrics, per-event analytics (`/organizer/events/:id/analytics`), promo management (`/organizer/promos`), waitlist viewing, **CSV exports** (formula-injection safe via `csv.util.ts`), attendee & check-in logs, and gate staff (`SCANNER`) creation/assignment.
  - Admin console (`/admin`, `/admin/events`, `/admin/users`, `/admin/orders`, `/admin/tickets`, `/admin/audit`) for KPIs, user/role management, event moderation, admin order refunds (`POST /api/v1/admin/orders/:id/refund`), PayWay `tranId`/`apv` monitoring, and security **Audit Logs** (`AuditModule`).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18.3, TypeScript 5.6, Vite 6 (`React.lazy` route code splitting), React Router 6, Tailwind CSS 3.4, GSAP, Lucide React, `qrcode.react`, `jsqr` |
| **Backend** | NestJS 10, TypeScript, Prisma ORM 5, `helmet`, `@nestjs/throttler`, `cookie-parser`, `bcryptjs`, `passport-jwt`, `google-auth-library`, `nodemailer`, Swagger / OpenAPI |
| **Database** | PostgreSQL 16 (`DECIMAL(10, 2)` money columns, UUID v4 keys, 5 versioned Prisma migrations, 11 models) |
| **Payments** | ABA PayWay Checkout (`PayWayService`), `MockPaymentProvider` (dev/QA) |
| **Testing** | Jest + Supertest (65 unit tests + 13 E2E tests), Vitest + React Testing Library (29 UI tests) |
| **Infrastructure** | Docker, Docker Compose, Nginx 1.27 Alpine (`frontend/nginx.conf`), GitHub Actions CI |

---

## Team

| Member | Role |
|---|---|
| SRENG Sophea | Project Manager |
| THA Channthy | Backend Engineer |
| LORN DaVid | Backend Engineer |
| NETHNIB Sovannarath | Frontend Developer |
| THAI Phanet | QA & DevOps Specialist |

---

## Project Structure

```text
E-Ticket/
├── .github/workflows/ci.yml   # GitHub Actions CI (backend-ci, frontend-ci, docker-ci)
├── .env.example               # Root environment template for Docker Compose & local dev
├── SECURITY.md                # Security policy and production deployment checklist
├── docker-compose.yml         # Production-style stack (PostgreSQL 16, NestJS API, Nginx SPA)
├── docker-compose.dev.yml     # Development Compose stack with hot-reload volumes
├── backend/                   # NestJS REST API
│   ├── prisma/
│   │   ├── schema.prisma      # 11 models (User, Event, TicketType, Order, OrderItem, Payment, Ticket, EventScanner, PromoCode, WaitlistEntry, AuditLog)
│   │   ├── migrations/        # 5 versioned Prisma SQL migrations
│   │   └── seed.ts            # Deterministic sample users, 6 events, tiers, order, and ticket
│   ├── src/
│   │   ├── common/            # Filters, interceptors, money, QR credential & CSV utilities
│   │   ├── config/            # Typed config & class-validator env validation (incl. STRICT_PRODUCTION_SECRETS)
│   │   └── modules/           # admin, audit, auth, events, health, notifications, orders, organizer, payments, prisma, promos, tickets, waitlist
│   └── test/                  # End-to-end Supertest integration suite (13 E2E scenarios)
├── frontend/                  # React + Vite SPA
│   ├── nginx.conf             # Production Nginx SPA routing, security headers & /api/ + /health proxy
│   ├── public/banners/        # Event banner assets
│   └── src/
│       ├── animations/        # GSAP & reduced-motion helpers
│       ├── components/        # UI, auth, common, dashboard, admin, scanner, and ticket components
│       ├── contexts/          # AuthContext, ToastContext
│       ├── hooks/             # useAuth, useDebounce, useGoogleAuth, usePayWayPlugin
│       ├── pages/             # Public, auth, customer, organizer, scanner, and admin pages
│       ├── services/          # Typed API client & module services
│       └── test/              # Vitest + React Testing Library suites (app.test.tsx & phase4.test.tsx)
└── docs/                      # Architecture, API contracts, requirements, audit, report & testing plan
```

---

## Quick Start (Docker — Recommended)

```bash
# 1. Copy environment variables
cp .env.example .env

# 2. Build and launch all containers
docker compose up -d --build

# 3. Check container health and logs
docker compose ps
docker compose logs -f
```

### Accessing Services
- **Frontend Web UI:** [http://localhost:3000](http://localhost:3000)
- **Backend API:** [http://localhost:4000](http://localhost:4000)
- **API Health Check:** [http://localhost:4000/health](http://localhost:4000/health) (or `http://localhost:3000/health` via Nginx)
- **Swagger OpenAPI Docs:** [http://localhost:4000/api/docs](http://localhost:4000/api/docs) *(in `production`, set `ENABLE_SWAGGER=true` to expose `/api/docs`)*

### Optional: Seed Sample Data
Run seeding from your local `backend/` directory (which connects to `eticket-postgres` on `localhost:5432`):

```bash
cd backend
npm install
npm run prisma:seed
```

To stop the stack: `docker compose down` *(or use `docker compose -f docker-compose.dev.yml up --build` for live-reload container development)*.

---

## Quick Start (Local Development)

### Prerequisites
- [Node.js](https://nodejs.org/) v20+ (CI uses Node 20)
- [PostgreSQL](https://www.postgresql.org/) v14+ (or Docker)

### 1. Start PostgreSQL & Configure Environment
```bash
docker compose up -d postgres
cp .env.example .env
cp backend/.env.example backend/.env
```
In `backend/.env`, ensure `DATABASE_URL` uses concrete values (`postgresql://postgres:postgres@localhost:5432/eticket?schema=public`) and set `CORS_ORIGIN=http://localhost:5173` / `FRONTEND_URL=http://localhost:5173` when using Vite dev server.

### 2. Backend Setup & Run
```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy    # Or `npx prisma db push` / `npx prisma migrate reset --force` on older local DBs
npm run prisma:seed          # Optional: seeds 4 demo accounts and 6 published events
npm run start:dev
```

### 3. Frontend Setup & Run
```bash
cd frontend
npm install
npm run dev
```
- **Frontend Dev Server:** [http://localhost:5173](http://localhost:5173)
- **Backend Swagger Docs:** [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

---

## Seeded Demo Accounts

Running `npm run prisma:seed` creates four accounts (password: `Password123!`, also available as 1-click pills on `/login`):

| Role | Email | Default Workspace |
|---|---|---|
| `ADMIN` | `admin@eticket.com` | `/admin` |
| `ORGANIZER` | `organizer@eticket.com` | `/organizer` |
| `SCANNER` | `scanner@eticket.com` | `/scanner` |
| `CUSTOMER` | `customer@eticket.com` | `/events` |

Sample issued ticket: **`TKT-2026-VIP-001`** (`VALID`).

---

## Frontend Routes

| Access | Routes | Purpose |
|---|---|---|
| **Public & Guest** | `/`, `/events`, `/events/:id`, `/organization`, `/checkout/:orderId` | Discovery, promo preview, sold-out waitlist, guest & authenticated checkout (PayWay / Mock / `$0` free) |
| **Auth** | `/login`, `/register`, `/register/organization` | Email/password & Google Sign-In flows |
| **Authenticated** | `/my-account`, `/my-tickets`, `/tickets`, `/tickets/:code` | Order history, QR wallet with PNG export & ticket transfer, ticket inspection |
| **Gate Staff** | `/scanner` | Continuous/single camera (`BarcodeDetector` + `jsqr`) & manual ticket check-in |
| **Organizer** | `/organizer`, `/organizer/events`, `/organizer/events/new`, `/organizer/events/:id/edit`, `/organizer/events/:id/analytics`, `/organizer/orders`, `/organizer/attendees`, `/organizer/check-ins`, `/organizer/promos`, `/organizer/team`, `/organizer/scanner` | Revenue KPIs, per-event analytics & waitlist, CSV exports, promo codes, buyers list, team & scanner management |
| **Admin** | `/admin`, `/admin/events`, `/admin/users`, `/admin/orders`, `/admin/tickets`, `/admin/audit` | Platform KPIs, moderation, user/role creation & updates, order refunds, PayWay sync, and audit logs |

---

## REST API Overview

All `/api/v1/*` responses use `{ success: true, data, timestamp }` on success and `{ success: false, statusCode, error, message, timestamp, path, method }` on error. See [`docs/api-contracts.md`](docs/api-contracts.md) or `/api/docs`.

| Module | Key Endpoints |
|---|---|
| **Root & Health** | `GET /`, `GET /health` |
| **Auth** | `POST /api/v1/auth/register/customer`, `/register/organization`, `/register`, `/login`, `GET /google/config`, `POST /google`, `POST /logout`, `GET /me`, `GET /profile` |
| **Events** | `GET /api/v1/events`, `GET /categories`, `GET /:id`, `POST`, `PATCH`, `DELETE` |
| **Tickets** | `POST/PATCH/DELETE /api/v1/tickets/types`, `GET /types/event/:eventId`, `GET /my`, `GET /scanner/events`, `GET /:code`, `POST /validate`, `POST /:id/transfer` |
| **Orders** | `POST /api/v1/orders`, `GET`, `GET /:id`, `POST /:id/cancel`, `POST /:id/confirm-free` |
| **Payments** | `POST/GET /api/v1/orders/:id/payment`, `POST /api/v1/payments/webhook`, `POST /api/v1/payments/payway/{prepare,verify,callback}` |
| **Promos** | `POST /api/v1/promos/validate`, `GET/POST /api/v1/promos`, `PATCH /api/v1/promos/:id` |
| **Waitlist** | `POST /api/v1/events/:eventId/waitlist`, `GET /api/v1/organizer/events/:eventId/waitlist` |
| **Organizer** | `GET /api/v1/organizer/dashboard`, `GET /orders`, `GET /orders/export`, `GET /events/:eventId/{analytics,attendees,attendees/export,check-ins}`, `GET/POST/DELETE /events/:eventId/scanners`, `GET/POST/DELETE /team` |
| **Admin** | `GET /api/v1/admin/overview`, `GET/POST /users`, `PATCH /users/:id`, `GET /orders`, `POST /orders/:id/refund`, `GET /tickets`, `GET /audit-logs` |

---

## Testing & Verification

```bash
# Backend unit & E2E tests (requires PostgreSQL for E2E)
cd backend
npm test           # 10 suites, 65 tests
npm run test:e2e   # 1 suite, 13 E2E scenarios
npm run build

# Frontend typecheck, unit/component tests, and production build
cd frontend
npm run typecheck
npm test           # 2 files, 29 tests
npm run build
```

---

## Documentation Index

- [`docs/architecture.md`](docs/architecture.md) — System architecture, 11-model PostgreSQL ERD, module design, and sequence flows
- [`docs/api-contracts.md`](docs/api-contracts.md) — Complete REST API request/response contracts
- [`docs/requirements.md`](docs/requirements.md) — Functional and non-functional requirements specification
- [`docs/IMPLEMENTATION_AUDIT.md`](docs/IMPLEMENTATION_AUDIT.md) — Baseline pre-upgrade audit
- [`docs/IMPLEMENTATION_REPORT.md`](docs/IMPLEMENTATION_REPORT.md) — Implementation summary and post-report additions
- [`docs/PROJECT_TESTING_PLANNING_AND_EXECUTION.md`](docs/PROJECT_TESTING_PLANNING_AND_EXECUTION.md) — Testing plan, test cases, and execution results
- [`SECURITY.md`](SECURITY.md) — Security policy and production deployment checklist
- [`backend/README.md`](backend/README.md) — Backend API setup and module reference
- [`frontend/README.md`](frontend/README.md) — Frontend SPA routes, code splitting, and testing

---

## Security

Never commit real passwords, JWT/QR secrets, OAuth secrets, `PAYWAY_API_KEY`, SMTP credentials, or `.env` files to Git. See [`SECURITY.md`](SECURITY.md) for vulnerability reporting and production hardening (`STRICT_PRODUCTION_SECRETS=true`).
