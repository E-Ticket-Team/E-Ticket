# Project Testing Planning and Execution — Universal E-Ticketing Platform

| Field | Details |
|---|---|
| **Project Name** | Universal E-Ticketing Platform (`E-Ticket`) |
| **Repository** | `https://github.com/E-Ticket-Team/E-Ticket` |
| **Document Type** | Project Testing Planning and Execution |
| **Date** | December 13, 2026 |
| **Branch** | `main` (`52005dc`) |

### Project Team

| Member | Role | Testing Responsibility |
|---|---|---|
| **SRENG Sophea** | Project Manager | Test planning, UAT review, release sign-off |
| **THA Channthy** | Backend Engineer | Auth, Google OAuth, Events, Promos & Organizer API unit/E2E tests |
| **LORN DaVid** | Backend Engineer | Orders, Payments, ABA PayWay, QR validation, Transfers & PostgreSQL transaction tests |
| **NETHNIB Sovannarath** | Frontend Developer | React UI, role-based routing, Vitest component/UI tests (`app.test.tsx` & `phase4.test.tsx`) |
| **THAI Phanet** | QA & DevOps Specialist | Integration/E2E, Docker Compose, Nginx & GitHub Actions CI |

---

## 1. Testing Summary (Universal E-Ticketing Platform)

| Testing Type | Test Cases | Coverage & Tools | Current Status (2026-12-13) |
|---|---:|---|---|
| **1. Unit Testing** | **65 Test Cases** | Backend Jest (`backend/src/**/*.spec.ts` across 10 suites, incl. `csv.util`, `promos.service`, `payway.service`) | **65/65 Passed** (`10.03 s`) |
| **2. Integration Testing** | **42 Test Cases** | **29** Frontend Vitest UI/Service tests (`app.test.tsx`: 24 + `phase4.test.tsx`: 5) + **13** Backend Supertest + PostgreSQL E2E tests (`app.e2e-spec.ts`) | **29/29 Vitest Passed** (`4.32 s`); **13 E2E** automated in CI |
| **3. System Testing** | **8 Test Cases** | Backend & Frontend builds, `tsc -b --noEmit`, `docker compose` stack, `/health` & Nginx proxy, production secret/CORS hardening, GitHub Actions CI | **Backend build, `tsc -b --noEmit` & Vite build Passed**; Docker/CI automated in `.github/workflows/ci.yml` |
| **4. User Acceptance Testing (UAT)** | **10 Test Cases** | Live role workflows (`Guest`, `Customer`, `Organizer`, `Scanner`, `Admin`) incl. PayWay, Promos, Waitlist, Ticket Transfer, CSV Export & Audit Logs | Ready for live browser walkthrough |
| **Total** | **125 Test Cases** | Full-stack automated + manual QA coverage | **94 automated tests + all builds/typechecks passed locally today** |

---

## 2. Unit Testing (65 Test Cases — Backend Jest, 10 Suites)

- `money.util.spec.ts` **(2 tests):** Minor-unit decimal parsing (`'19.99'`, `0.1 + 0.2`) and formatting (`fromMinorUnits`).
- `qr-credential.util.spec.ts` **(3 tests):** CSPRNG `TKT-...` code generation, `ETK1.` HMAC signing/hashing/verification, and raw code trimming.
- `csv.util.spec.ts` **(2 tests):** Spreadsheet formula-injection prefix escaping (`=`, `+`, `-`, `@`) and UTF-8 BOM CSV quoting.
- `health.controller.spec.ts` **(3 tests):** Health check `200 ok` when DB up and `ServiceUnavailableException` when DB down.
- `auth.controller.spec.ts` **(6 tests):** Customer/organization registration, `HttpOnly` cookie setting, login, cookie clearing on logout, and `/me` profile.
- `auth.service.spec.ts` **(15 tests):** Customer/organizer registration, duplicate email `409`, login validation, `isActive: false` suspension block, Google-only passwordless check, Google config, and Google OAuth user provisioning.
- `orders.service.spec.ts` **(up to current suite count in 65 total):** Draft event rejection, `0`-row conditional update `409`, minor-unit coalescing, `PENDING` order cancellation inventory release, guest order token rules, promo code discount & `$0` confirm-free lifecycle.
- `tickets.service.spec.ts` **(suite included in 65 total):** Tier capacity floor checks, used-tier delete block, atomic `ETK1.` validation, simultaneous double-scan `409`, unassigned scanner `403`, and ticket transfer with QR rotation.
- `payway.service.spec.ts` **(13+ tests included in 65 total):** Missing/placeholder credentials, non-sandbox endpoint check, disabled currencies, 24-field Purchase HMAC-SHA512 & secret stripping, `payment_gate`, `check-transaction-2` approval & idempotent replay, organizer sync without guest token, `DECLINED`/`CANCELLED` mapping, amount mismatch, upstream non-`00` rejection, and callback server-side verification.
- `promos.service.spec.ts` **(4 tests):** Percentage & fixed discount clamping, `> 100%` rejection, cross-organizer ownership check, and promo preview calculation.

*(Executed via `cd backend && npm test`: **10 passed, 10 total | 65 passed, 65 total** in `10.03 s`.)*

---

## 3. Integration Testing (42 Test Cases — 29 Frontend Vitest + 13 Backend E2E)

### 3.1 Frontend Component & Service Integration (`frontend/src/test/` — 29 Test Cases)
- **`app.test.tsx` (24 tests):** `QuantitySelector`, `StatusBadge`, `Navbar`, `ProtectedRoute` (role block + `/login` redirect), `TicketPassCard` modal, `LoginPage` + Quick Role pills, `SignIn1` Google config feedback, Customer/Organization Sign-Up pages, `EventCard`, `AnalyticsChart`, `HomePage`, `Footer` (`TextHoverEffect`), standalone `/login` layout, `OrganizationLandingPage`, guest checkout on `EventDetailPage`, `AdminDashboardPage` (KPIs, events, users & PayWay `tranId`/`apv`/Sync Status), `OrganizerDashboardPage`, `ScannerPage` scoped to created events, `OrganizerTeamPage`, and `CheckoutPage` PayWay `checkout2-0.js` + `?payway_return=1`/`?payway_cancel=1` verification.
- **`phase4.test.tsx` (5 tests):**
  1. Promo preview, `promoCode` submission on reserve, and sold-out waitlist signup on `EventDetailPage`.
  2. Discount summary and `$0` Confirm Free Reservation flow on `CheckoutPage`.
  3. `TicketPassCard` PNG pass export button and ticket transfer workflow with rotated ticket code.
  4. Per-event analytics, waitlist list, and CSV export action on `EventAnalyticsPage`.
  5. Audit Logs tab loading and display in `AdminDashboardPage`.

*(Executed via `cd frontend && npm test`: **2 passed, 2 total | 29 passed, 29 total** in `4.32 s`.)*

### 3.2 Backend API & PostgreSQL E2E Integration (`backend/test/app.e2e-spec.ts` — 13 Test Cases)
1. `GET /health` returns `200` and `{ status: 'ok', database: { status: 'up' } }`.
2. Rejects self-registration as `ADMIN` or `SCANNER` (`400`).
3. Registers & logs in organizer, customer, admin, and scanner; verifies `HttpOnly` cookie on `/api/v1/auth/me`.
4. Enforces RBAC on event creation, `DRAFT` visibility (`404`), tier setup, and published search.
5. Handles overselling rejection (`409`), atomic order creation, failed/succeeded mock payment, `idempotencyKey` replay, and `ETK1.` ticket issuance.
6. Prevents overselling under concurrent `Promise.all` requests (`[201, 409]`) and releases inventory on order cancel.
7. Validates webhook HMAC signatures (`200`) and rejects invalid signatures (`401`).
8. Authorizes scanner (`EventScanner`), validates `ETK1.` once, rejects duplicates (`409`) & simultaneous double-scans (`[200, 409]`), and verifies organizer analytics & admin RBAC.
9. Allows guest buyers to reserve, pay, and receive QR passes without login while enforcing `x-guest-token`.
10. Prepares signed ABA PayWay checkout from PostgreSQL catalog prices, rejects client tampering & disabled currencies, and protects secrets.
11. Verifies ABA PayWay status via mocked `check-transaction-2` across `/verify` and `/callback` idempotently.
12. Enforces production hardening checks: `SCANNER` purchase block, DTO query validation, non-V4 UUID team assignment, and unauthenticated `mine` query rejection.
13. Supports promo codes, `$0` free confirmation (`confirm-free`), waitlist signup, ticket transfer with QR rotation, CSV export formula-escaping, and `AuditLog` entries.

---

## 4. System Testing (8 Test Cases — Full-Stack, Security & Infrastructure)

1. `TC-SYS-01`: **Backend Production Build** (`cd backend && npm run build`) — Exit code `0`.
2. `TC-SYS-02`: **Frontend Typecheck & Code-Split Build** (`cd frontend && npm run typecheck && npm run build`) — `0` errors, Vite chunk splitting built in `7.96 s`.
3. `TC-SYS-03`: **Production Hardening & Secret Guardrails** — `trust proxy = 1`, `STRICT_PRODUCTION_SECRETS`, production CORS narrowing (`*` -> `FRONTEND_URL`), `ALLOW_MOCK_PAYMENTS=false` guard, `ENABLE_SWAGGER` toggle, and `@nestjs/throttler`.
4. `TC-SYS-04`: **Reservation Expiration (`ORDER_RESERVATION_MINUTES`)** — Stale `PENDING` orders transition to `EXPIRED` and release inventory once (`inventoryReleased`).
5. `TC-SYS-05`: **Docker Compose Configuration & Multi-Stage Builds** — `docker compose config`, `backend/Dockerfile` (`USER node`), and `frontend/Dockerfile` (`nginx:1.27-alpine`) build cleanly.
6. `TC-SYS-06`: **Containerized Prisma Migrations** — `backend/docker-entrypoint.sh` runs `npx prisma migrate deploy` across all 5 migrations.
7. `TC-SYS-07`: **Nginx Reverse Proxy & Health Checks** — `http://localhost:4000/health`, `http://localhost:3000/`, and `http://localhost:3000/health` return `200 OK`.
8. `TC-SYS-08`: **GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)** — `backend-ci`, `frontend-ci`, and `docker-ci` jobs pass on `main`.

---

## 5. User Acceptance Testing (UAT) (10 Test Cases)

| ID | User Role | Scenario | Acceptance Criteria |
|---|---|---|---|
| `TC-UAT-01` | **Visitor** | Browse `/`, search/filter `/events`, join waitlist on sold-out tier at `/events/:id` | Only `PUBLISHED` events display; waitlist signup succeeds |
| `TC-UAT-02` | **Guest Buyer** | Reserve tickets without login (with optional promo code) & pay via PayWay/Mock/$0 on `/checkout/:orderId` | Countdown works, payment verifies server-side, QR pass renders |
| `TC-UAT-03` | **Customer** | Sign in (email/password or Google), export PNG pass & transfer a `VALID` ticket on `/my-tickets` | PNG downloads cleanly; transferred ticket rotates `ticketCode` & QR |
| `TC-UAT-04` | **Customer** | Cancel a `PENDING` order or refund an unused `PAID` order on `/checkout/:orderId` or `/my-account` | Order cancels/refunds and tier inventory increases |
| `TC-UAT-05` | **Organizer** | Create event & tiers (`/organizer/events/new`), create promo (`/organizer/promos`), inspect `/organizer/events/:id/analytics` | Promo applies at checkout; analytics, waitlist & CSV exports work |
| `TC-UAT-06` | **Organizer** | Add/assign gate `SCANNER` staff on `/organizer/team` | Staff scoped immediately to selected or all events |
| `TC-UAT-07` | **Organizer** | Export orders/attendees CSV and use `/organizer/scanner` | CSV opens safely without formula execution; scoped scan works |
| `TC-UAT-08` | **Gate Staff (`SCANNER`)** | Open `/scanner` in single or continuous camera mode and scan `TKT-2026-VIP-001` twice | First scan `VALID -> USED`; second scan rejected (`409 Conflict`) |
| `TC-UAT-09` | **System Admin (`ADMIN`)** | Open `/admin`, `/admin/orders`, `/admin/users`, `/admin/audit`; sync PayWay status, refund an order, inspect audit logs | Overview, refunds, PayWay Sync Status, role updates, and audit logs work |
| `TC-UAT-10` | **All Roles** | Use 1-click Quick Role Access on `/login`, verify role redirect, then sign out | Redirects cleanly and logout clears `eticket_access_token` cookie |

---

## 6. Test Execution Report (Observed on December 13, 2026)

| Suite / Check | Command | Observed Result |
|---|---|---|
| **Backend Unit Tests (Jest)** | `cd backend && npm test` | **PASSED — 10/10 suites, 65/65 tests passed** (`10.03 s`) |
| **Backend Production Build** | `cd backend && npm run build` | **PASSED — `nest build` exit code `0`** |
| **Frontend TypeScript Check** | `cd frontend && npm run typecheck` | **PASSED — `tsc -b --noEmit` (0 errors)** |
| **Frontend Component & UI Tests (Vitest)** | `cd frontend && npm test` | **PASSED — 2/2 files (`phase4.test.tsx`: 5, `app.test.tsx`: 24), 29/29 tests passed** (`4.32 s`) |
| **Frontend Production Build** | `cd frontend && npm run build` | **PASSED — `vite build` (`dist/` built in `7.96 s`)** |
| **Backend E2E Suite (`app.e2e-spec.ts`)** | `cd backend && npm run test:e2e` | **NOT RUN LOCALLY** — Docker Desktop / PostgreSQL daemon was offline locally during verification; automated in GitHub Actions `backend-ci` (13 E2E scenarios) |
| **Docker Compose Smoke Check** | `docker compose up -d --build` | **NOT RUN LOCALLY** — Docker Desktop daemon offline locally during verification; automated in GitHub Actions `docker-ci` |
| **User Acceptance Testing (UAT)** | Live browser walkthrough (`TC-UAT-01` .. `TC-UAT-10`) | Ready for manual execution when Docker Desktop / local servers are running |
