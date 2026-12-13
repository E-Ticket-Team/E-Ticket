# E-Ticket Backend API

NestJS 10 REST API for the Universal E-Ticketing Platform, featuring modular domain architecture, PostgreSQL integration via Prisma ORM 5, dual HttpOnly cookie + Bearer JWT authentication, Google OAuth 2.0 sign-in, atomic order reservations, promo codes, sold-out waitlists, **ABA PayWay Checkout**, transactional emails (`nodemailer`), audit logging, CSV exports, ticket transfers, HMAC-signed QR passes, and Swagger OpenAPI documentation.

## Architecture & Directory Structure

```text
backend/
├── prisma/
│   ├── migrations/             # 5 versioned Prisma SQL migrations
│   ├── schema.prisma           # 11 models (User, Event, TicketType, Order, OrderItem, Payment, Ticket, EventScanner, PromoCode, WaitlistEntry, AuditLog)
│   └── seed.ts                 # Idempotent seed script (4 role accounts, 6 events, tiers, order, ticket)
├── src/
│   ├── common/
│   │   ├── constants/          # Canonical UUID regex constant
│   │   ├── filters/            # Global AllExceptionsFilter and HttpExceptionFilter
│   │   ├── interceptors/       # LoggingInterceptor and TransformInterceptor
│   │   └── utils/              # money.util.ts, qr-credential.util.ts (ETK1 HMAC), csv.util.ts (formula-safe CSV)
│   ├── config/
│   │   ├── configuration.ts    # Typed configuration loader (DB, JWT, Orders, Google, PayWay, SMTP, Security)
│   │   └── env.validation.ts   # Startup validation & STRICT_PRODUCTION_SECRETS enforcement
│   ├── modules/
│   │   ├── admin/              # Overview, user/role management, global orders & refunds, tickets, audit logs
│   │   ├── audit/              # Global AuditService writing persistent security & admin AuditLog records
│   │   ├── auth/               # Cookie/Bearer JWT auth, Google OAuth, RBAC guards & decorators
│   │   ├── events/             # Paginated discovery, category listing, owner-enforced CRUD
│   │   ├── health/             # GET /health database readiness & latency probe
│   │   ├── notifications/      # Global NotificationsService (nodemailer SMTP / safe dev log fallback)
│   │   ├── orders/             # Serializable reservations, guest checkout, promo discounts, $0 confirm-free, expiration & refunds
│   │   ├── organizer/          # Revenue analytics, buyers list, CSV exports, attendees, check-ins & team scanners
│   │   ├── payments/           # MockPaymentProvider (dev/QA), PayWayService & PayWayHttpClient
│   │   ├── prisma/             # Global PrismaService & SELECT 1 health check
│   │   ├── promos/             # PromoCode validation preview & organizer/admin CRUD
│   │   ├── tickets/            # Ticket tier CRUD, my tickets, transfer & QR rotation, ETK1 validation
│   │   └── waitlist/           # Sold-out tier waitlist signup & organizer waitlist view
│   ├── app.controller.ts       # GET / root info endpoint
│   ├── app.module.ts           # Root module (ConfigModule, ThrottlerGuard, 13 feature/infra modules)
│   └── main.ts                 # Bootstrap (trust proxy, Helmet, cookie-parser, CORS, ValidationPipe, Swagger)
├── test/
│   ├── app.e2e-spec.ts         # Self-contained Supertest E2E suite against PostgreSQL (13 E2E tests)
│   └── jest-e2e.json
├── .env.example
├── Dockerfile
├── docker-entrypoint.sh
├── package.json
└── tsconfig.json
```

## Key Features

- **Security Middleware, Reverse Proxy & Rate Limiting:** Configured with `app.set('trust proxy', 1)` for Nginx, `helmet` (`crossOriginOpenerPolicy: same-origin-allow-popups`), `cookie-parser`, credential-enabled CORS (in `production`, wildcard `*` is automatically narrowed to `FRONTEND_URL`; `allowedHeaders` includes `x-guest-token`), global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`), and `@nestjs/throttler` (200 req/min global default + stricter route throttles).
- **Production Secret & Swagger Guardrails:** `STRICT_PRODUCTION_SECRETS=true` fails startup if default dev `JWT_SECRET`/`QR_SIGNING_SECRET` or `COOKIE_SECURE=false` are used in `production`; Swagger `/api/docs` is disabled in `production` unless `ENABLE_SWAGGER=true`.
- **Authentication & Google OAuth:** Dual `HttpOnly` cookie + `Authorization: Bearer` JWT extraction (`JwtStrategy`), `isActive` suspension check, `CUSTOMER`/`ORGANIZER` public registration restriction, and Google Sign-In (`google-auth-library`).
- **Atomic Orders, Guest Checkout, Promos & Waitlist:**
  - `Serializable` transactions with `P2034` retries, minor-unit math (`money.util.ts`), `guestTokenHash`, `PromoCode` discounts, `POST /orders/:id/confirm-free` for `$0.00` orders, and `inventoryReleased` single-release guards.
  - Sold-out event tiers accept waitlist signups (`WaitlistEntry`), and releasing/restocking inventory can trigger waitlist notifications.
- **ABA PayWay & Mock Payments:**
  - `PayWayService` (`sandbox` / `production` mode via `PAYWAY_ENVIRONMENT`), HMAC-SHA512 signed requests, server-side `check-transaction-2` verification, `tranId`/`apv`/`gatewayStatusCode`, and secret-free `metadata`.
  - `MockPaymentProvider` is disabled in `production` unless `ALLOW_MOCK_PAYMENTS=true`.
  - Webhooks (`POST /payments/webhook`) verify HMAC-SHA256 using `WEBHOOK_SECRET` (or `QR_SIGNING_SECRET` fallback).
- **Ticket Transfer, Gate Check-In, CSV Exports & Audit Logs:**
  - `POST /api/v1/tickets/:id/transfer` transfers ownership of a `VALID` ticket and rotates both `ticketCode` and `qrTokenHash`.
  - `POST /api/v1/tickets/validate` authorizes `ADMIN`, owning `ORGANIZER`, or assigned `SCANNER` (`EventScanner`) and executes an atomic `updateMany({ where: { id, status: 'VALID' } })` (`409 Conflict` on duplicate/concurrent scans).
  - `csv.util.ts` escapes formula-injection characters (`=`, `+`, `-`, `@`) with UTF-8 BOM for `/organizer/orders/export` and `/organizer/events/:eventId/attendees/export`.

## Environment Variables

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `PORT` | HTTP server port | `4000` |
| `API_PREFIX` | Global route prefix (excludes `/` and `/health`) | `api/v1` |
| `CORS_ORIGIN` | Allowed origins (narrowed to `FRONTEND_URL` if `*` in `production`) | `*` |
| `FRONTEND_URL` | Frontend origin used for PayWay links, emails & production CORS | `http://localhost:3000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/eticket?schema=public` |
| `JWT_SECRET` | Secret key for signing JWTs | `eticket-jwt-secret-key-change-in-production-2026` |
| `JWT_EXPIRES_IN` | JWT & cookie lifetime | `7d` |
| `QR_SIGNING_SECRET` | Secret for HMAC-SHA256 `ETK1.` QR tokens | Falls back to `JWT_SECRET` |
| `COOKIE_SECURE` | Set `HttpOnly` cookie `secure` flag (`true` under HTTPS) | `false` |
| `ORDER_RESERVATION_MINUTES` | Pending order reservation TTL in minutes | `15` |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth 2.0 Web Client ID | `""` |
| `PAYWAY_ENVIRONMENT` | PayWay mode (`sandbox` \| `production`) | `sandbox` |
| `PAYWAY_MERCHANT_ID` | ABA PayWay Merchant ID (server-side only) | `""` |
| `PAYWAY_API_KEY` | ABA PayWay API Key for HMAC-SHA512 (server-side only) | `""` |
| `PAYWAY_PURCHASE_URL` | ABA PayWay purchase endpoint (`https://...`) | Sandbox URL |
| `PAYWAY_CHECK_TRANSACTION_URL` | ABA PayWay `check-transaction-2` endpoint (`https://...`) | Sandbox URL |
| `PAYWAY_CALLBACK_URL` | Optional pushback callback URL | `""` |
| `PAYWAY_ENABLED_CURRENCIES` | Comma-separated 3-letter ISO currency codes | `USD` |
| `PAYWAY_ENABLE_PAYMENT_GATE` | Include `payment_gate="0"` on PayWay form | `false` |
| `WEBHOOK_SECRET` | Dedicated HMAC secret for `/payments/webhook` | Falls back to `QR_SIGNING_SECRET` |
| `ALLOW_MOCK_PAYMENTS` | Allow `MOCK` payments in `production` (`true`/`false`) | `false` |
| `ENABLE_SWAGGER` | Expose `/api/docs` in `production` (`true`/`false`) | `false` |
| `STRICT_PRODUCTION_SECRETS` | Enforce non-default secrets & `COOKIE_SECURE=true` in `production` | `false` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional SMTP settings for `NotificationsService` | `""` (logs safely in dev) |

## Setup & Running Instructions

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate deploy   # Or `npx prisma db push` / `npx prisma migrate reset --force` on older local DBs
npm run prisma:seed         # Optional: seeds 4 accounts, 6 events, sample order & ticket
npm run start:dev           # Development watch mode
npm run build && npm run start:prod
```

## Testing

```bash
npm test           # Unit tests (Jest — 10 suites, 65 tests)
npm run test:e2e   # End-to-end tests (1 suite, 13 scenarios; requires running PostgreSQL)
```

## REST API Overview

- **Root & Health:** `GET /`, `GET /health`
- **Auth (`/api/v1/auth`):** `POST /register/customer`, `/register/organization`, `/register`, `/login`, `GET /google/config`, `POST /google`, `POST /logout`, `GET /me`, `GET /profile`
- **Events (`/api/v1/events`):** `GET /categories`, `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`
- **Tickets (`/api/v1/tickets`):** `POST /types`, `PATCH /types/:id`, `DELETE /types/:id`, `GET /types/event/:eventId`, `GET /my`, `GET /scanner/events`, `GET /:code`, `POST /validate`, `POST /:id/transfer`
- **Orders (`/api/v1/orders`):** `POST /`, `GET /`, `GET /:id`, `POST /:id/cancel`, `POST /:id/confirm-free`
- **Payments (`/api/v1`):** `POST /orders/:id/payment`, `GET /orders/:id/payment`, `POST /payments/webhook`, `POST /payments/payway/{prepare,verify,callback}`
- **Promos (`/api/v1/promos`):** `POST /validate`, `GET /`, `POST /`, `PATCH /:id`
- **Waitlist (`/api/v1`):** `POST /events/:eventId/waitlist`, `GET /organizer/events/:eventId/waitlist`
- **Organizer (`/api/v1/organizer`):** `GET /dashboard`, `GET /orders`, `GET /orders/export`, `GET /events/:eventId/{analytics,attendees,attendees/export,check-ins}`, `GET/POST/DELETE /events/:eventId/scanners`, `GET/POST/DELETE /team`
- **Admin (`/api/v1/admin`):** `GET /overview`, `GET/POST /users`, `PATCH /users/:id`, `GET /orders`, `POST /orders/:id/refund`, `GET /tickets`, `GET /audit-logs`
