# Requirements Specification — Universal E-Ticketing Platform

This document defines the functional and non-functional requirements implemented in the **Universal E-Ticketing Platform**.

---

## 1. User Roles & Permissions

| Role | Description & Capabilities |
|---|---|
| `CUSTOMER` | Discover published events, join waitlists, apply promo codes, reserve/purchase tickets, cancel/refund unused orders, view/export PNG QR passes (`/my-tickets`), transfer valid tickets, inspect own tickets |
| `GUEST` *(unauthenticated buyer)* | Browse published events, join sold-out waitlists, reserve/pay via guest checkout (`guestName`, `guestEmail`, optional `guestPhone`) using a cryptographic `guestToken`, cancel/refund unused guest orders |
| `ORGANIZER` | Create and manage own events and ticket tiers, manage promo codes & waitlists, export CSV reports, view revenue analytics & buyers list, sync PayWay order status for own events, provision/assign `SCANNER` gate staff, and scan own events |
| `SCANNER` | View authorized events (`EventScanner`) and perform single/continuous gate QR/code check-in (`POST /api/v1/tickets/validate`); prohibited from purchasing tickets |
| `ADMIN` | Full platform visibility: overview KPIs, user/role creation & suspension, event moderation, admin order refunds, global order/ticket & PayWay monitoring, audit log inspection, and gate scanning |

---

## 2. Functional Requirements

### FR-1: Authentication & Account Lifecycle
- **FR-1.1:** Users can register publicly as `CUSTOMER` or `ORGANIZER` via email/password (`POST /api/v1/auth/register/customer`, `/register/organization`, `/register`). Public self-registration of `ADMIN` or `SCANNER` roles must be rejected.
- **FR-1.2:** Users can authenticate via email/password (`POST /api/v1/auth/login`) or **Google OAuth 2.0 Sign-In** (`POST /api/v1/auth/google`), receiving both an `HttpOnly` session cookie (`eticket_access_token`) and a JWT Bearer token.
- **FR-1.3:** Suspended accounts (`isActive = false`) must be denied login, Google Sign-In, and API access.
- **FR-1.4:** Users can sign out (`POST /api/v1/auth/logout`), clearing the session cookie.

### FR-2: Event Discovery, Waitlist & Organizer Management
- **FR-2.1:** Unauthenticated callers and non-owners can browse only `PUBLISHED` (and explicitly filtered `COMPLETED`) events with pagination, search, category filter, date bounds, and sorting.
- **FR-2.2:** Organizers can create events (`DRAFT` or `PUBLISHED`), update event details/status, and delete events that have no orders or issued tickets.
- **FR-2.3:** Event organizers can create, update, and delete ticket tiers (`TicketType`). Reducing `totalQuantity` below already reserved or sold inventory must be rejected.
- **FR-2.4:** Visitors can join a waitlist (`POST /api/v1/events/:eventId/waitlist`) when a ticket tier is sold out, and organizers can view waitlist signups (`GET /api/v1/organizer/events/:eventId/waitlist`).

### FR-3: Order Reservation, Guest Checkout & Promo Codes
- **FR-3.1:** Buyers (authenticated or guest; excluding `SCANNER`) can reserve 1–20 tickets per tier in a single order (`POST /api/v1/orders`).
- **FR-3.2:** Ticket prices, promo discounts (`PERCENTAGE` / `FIXED`), and totals must be computed server-side from database records in integer minor units (cents).
- **FR-3.3:** Inventory must be decremented atomically inside a `Serializable` transaction; insufficient stock returns `409 Conflict`.
- **FR-3.4:** Pending orders expire after `ORDER_RESERVATION_MINUTES` (default 15 minutes). Expired/cancelled `PENDING` orders and refunded unused `PAID` orders release `remainingQuantity` **exactly once** (`inventoryReleased` guard).
- **FR-3.5:** Orders discounted to `$0.00` by a promo code can be confirmed directly via `POST /api/v1/orders/:id/confirm-free`.

### FR-4: Payment Processing, ABA PayWay, Emails & QR Issuance
- **FR-4.1:** Payments support **ABA PayWay Checkout** (`PAYWAY` via `PayWayService`: `/payments/payway/prepare`, `/verify`, `/callback`) and `MOCK` (development/QA via `MockPaymentProvider`, disabled in `production` unless `ALLOW_MOCK_PAYMENTS=true`).
- **FR-4.2:** ABA PayWay requests must be prepared server-side from PostgreSQL catalog prices, signed with HMAC-SHA512 (`PAYWAY_API_KEY` never exposed to frontend or DB `metadata`), restricted to `PAYWAY_ENABLED_CURRENCIES`, and fulfilled **only** after server-side `check-transaction-2` confirmation (`status === '00'` + amount/currency match).
- **FR-4.3:** Repeated payment requests with the same `idempotencyKey` or already-`PAID` orders must replay the recorded result without double-charging or issuing duplicate tickets.
- **FR-4.4:** Payment webhooks (`POST /api/v1/payments/webhook`) verify HMAC-SHA256 `x-webhook-signature` against `WEBHOOK_SECRET` (or `QR_SIGNING_SECRET`).
- **FR-4.5:** Settled orders issue unique `TKT-XXXXXX-XXXXXX` tickets storing SHA-256 `qrTokenHash` of signed `ETK1.` credentials and trigger optional SMTP confirmation emails (`NotificationsService`).

### FR-5: Ticket Transfer, Gate Validation & Team Staff Management
- **FR-5.1:** Ticket owners can transfer a `VALID` ticket (`POST /api/v1/tickets/:id/transfer`), which updates ownership and rotates both `ticketCode` and `qrTokenHash`.
- **FR-5.2:** Only `ADMIN`, the event's `ORGANIZER`, or a `SCANNER` explicitly assigned via `EventScanner` may validate tickets for an event.
- **FR-5.3:** Gate check-in supports single and continuous camera QR scanning (`BarcodeDetector` + `jsqr`) and manual entry, atomically transitioning `VALID -> USED` (`409 Conflict` on duplicate/concurrent scans).
- **FR-5.4:** Organizers can manage gate staff (`GET/POST/DELETE /api/v1/organizer/team` and `/events/:eventId/scanners`).

### FR-6: Dashboards, CSV Exports & Audit Logs
- **FR-6.1:** Organizers have a studio workspace (`/organizer/*`) with revenue analytics, per-event analytics, promo management, waitlist views, formula-safe CSV exports (`/orders/export`, `/attendees/export`), buyers list, attendees, check-ins, and team roles.
- **FR-6.2:** Admins have a console (`/admin/*`) with platform KPIs, 14-day sales analytics, event moderation, user/role management (self-demotion/suspension blocked), admin order refunds (`POST /admin/orders/:id/refund`), PayWay `tranId`/`apv`/Sync Status monitoring, and audit logs (`GET /admin/audit-logs`).

---

## 3. Non-Functional Requirements

- **NFR-1 Security:** Passwords hashed with `bcryptjs` (10 rounds); `trust proxy = 1`; Helmet (`COOP: same-origin-allow-popups`); production CORS narrowed from `*` to `FRONTEND_URL`; `STRICT_PRODUCTION_SECRETS=true` secret guard; Swagger hidden in production unless `ENABLE_SWAGGER=true`; `ValidationPipe` (`forbidNonWhitelisted: true`); rate limiting (`@nestjs/throttler`); timing-safe comparison for tokens & signatures; CSV formula-injection escaping.
- **NFR-2 Concurrency & Reliability:** `Serializable` transactions with `P2034` retries for order reservations; atomic `updateMany` guards for inventory claiming, order expiration, and ticket check-in.
- **NFR-3 Monetary Accuracy:** PostgreSQL `DECIMAL(10, 2)` columns paired with integer cent math (`money.util.ts`).
- **NFR-4 Observability & Auditing:** Structured request logging (`LoggingInterceptor`), unified error envelopes, persistent `audit_logs` (`AuditModule`), and `GET /health` with PostgreSQL latency reporting.
- **NFR-5 Portability, Performance & CI/CD:** Multi-stage Docker builds (`backend/Dockerfile`, `frontend/Dockerfile`), Nginx reverse proxy (`frontend/nginx.conf`), frontend `React.lazy` code splitting, and GitHub Actions CI (`backend-ci`, `frontend-ci`, `docker-ci`).
