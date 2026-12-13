# Security Policy — Universal E-Ticketing Platform

## 1. Supported Versions

Security fixes are actively maintained on the default `main` branch of `E-Ticket-Team/E-Ticket`.

| Branch / Version | Supported | Notes |
|---|---|---|
| `main` (`1.x`) | Yes | Active development and security fixes |
| Older feature branches (`feat/**`, `dev-*`) | No | Merge into or rebase onto `main` |

---

## 2. Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub Issues, Pull Requests, or Discussions.**

If you discover a security issue (such as authentication/RBAC bypass, QR credential forgery, payment/order race condition, SQL injection, or exposed secrets):

1. **GitHub Private Vulnerability Reporting (Preferred):** Open a private security advisory at [`https://github.com/E-Ticket-Team/E-Ticket/security/advisories/new`](https://github.com/E-Ticket-Team/E-Ticket/security/advisories/new).
2. **Direct Contact:** Reach out privately to the project maintainers at `support@eticket.com.kh` with `[SECURITY]` in the subject line.

### What to Include
- Clear description of the vulnerability and affected endpoint, page, or file path.
- Step-by-step reproduction instructions or minimal proof-of-concept (without targeting production data or real user accounts).
- Potential impact (e.g., privilege escalation, double-spend, duplicate ticket redemption, data exposure).

---

## 3. Implemented Security Architecture

The platform enforces security controls server-side in NestJS (`backend/`) and PostgreSQL (`backend/prisma/`):

- **Authentication & Sessions (`AuthModule`):**
  - Passwords hashed with `bcryptjs` (`10` salt rounds) and excluded from all API profile projections.
  - Dual JWT extraction supporting `HttpOnly` session cookies (`eticket_access_token`, `sameSite: 'lax'`) and `Authorization: Bearer <token>`.
  - Public registration (`POST /api/v1/auth/register*`) restricted strictly to `CUSTOMER` and `ORGANIZER` (`PublicRegistrationRole`), blocking self-assignment of `ADMIN` or `SCANNER`.
  - Google OAuth 2.0 tokens verified server-side (`google-auth-library`) against `GOOGLE_CLIENT_ID`.
  - Soft-suspended accounts (`isActive === false`) are blocked on login, Google auth, and every JWT-protected request.
- **Authorization, Reverse Proxy & Input Validation:**
  - `app.set('trust proxy', 1)` ensures `@nestjs/throttler` evaluates real client IPs behind Nginx.
  - `JwtAuthGuard`, `RolesGuard`, and service-level resource ownership checks enforce permissions across `ADMIN`, `ORGANIZER`, `SCANNER`, and `CUSTOMER` roles (`SCANNER` accounts are blocked from purchasing tickets).
  - Global `ValidationPipe` enforces `whitelist: true` and `forbidNonWhitelisted: true`.
  - HTTP hardening via `helmet` (`crossOriginOpenerPolicy: same-origin-allow-popups`), `cookie-parser`, credentialed CORS (`main.ts` narrows wildcard `CORS_ORIGIN="*"` in `production` to `FRONTEND_URL`), and `@nestjs/throttler` rate limiting (200 req/min global default + stricter limits on auth, orders, promos, waitlist, PayWay, and ticket validation/transfer).
  - Production Nginx (`frontend/nginx.conf`) adds `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
- **Orders, Payments, ABA PayWay & QR Credentials:**
  - Order reservations run inside `Serializable` PostgreSQL transactions with conditional `remainingQuantity` decrements and server-side integer minor-unit pricing (`money.util.ts`) including `PromoCode` discounts.
  - Pending order expiration and cancellation/refunds use an atomic `inventoryReleased` guard to prevent double inventory restoration.
  - **ABA PayWay (`PayWayService`):** `PAYWAY_MERCHANT_ID` and `PAYWAY_API_KEY` remain strictly server-side (never exposed in `VITE_*` or DB `metadata`); checkout totals are recomputed from catalog prices, currencies are validated against `PAYWAY_ENABLED_CURRENCIES`, endpoints are validated for HTTPS URLs (`PAYWAY_ENVIRONMENT=sandbox|production`), and order fulfillment occurs **only** after server-side `check-transaction-2` confirmation (`status === '00'`, amount & currency match).
  - `MockPaymentProvider` is disabled in `production` unless `ALLOW_MOCK_PAYMENTS=true`; webhooks (`POST /api/v1/payments/webhook`) verify HMAC-SHA256 `x-webhook-signature` headers using `WEBHOOK_SECRET` (falling back to `QR_SIGNING_SECRET`) via `crypto.timingSafeEqual`.
  - Guest order access uses random 32-byte `guestToken` credentials stored only as SHA-256 `guestTokenHash` digests and verified in constant time.
  - Issued tickets use non-sequential `TKT-XXXXXX-XXXXXX` codes and HMAC-SHA256 signed `ETK1.<ticketCode>.<sig>` QR credentials, storing only SHA-256 `qrTokenHash` in PostgreSQL. **Ticket transfers** (`POST /api/v1/tickets/:id/transfer`) rotate both `ticketCode` and `qrTokenHash`, invalidating the old QR pass.
  - Gate check-in (`POST /api/v1/tickets/validate`) enforces event-scoped authorization (`EventScanner` / owner / admin) and performs an atomic conditional update (`WHERE status = 'VALID'`) to reject concurrent or duplicate scans with `409 Conflict`.
- **CSV Export, Auditing & Container Hygiene:**
  - CSV exports (`csv.util.ts`) neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`, tab, CR).
  - Security-sensitive admin, order, refund, and transfer actions are recorded in `audit_logs` (`AuditModule`).
  - Backend Docker container runs as the unprivileged `node` user (`backend/Dockerfile`); Swagger `/api/docs` is disabled in `production` unless `ENABLE_SWAGGER=true`.

---

## 4. Production Deployment Checklist

1. **Enable Strict Secret Validation:** Set `STRICT_PRODUCTION_SECRETS=true`, provide unique 24+ character `JWT_SECRET` and `QR_SIGNING_SECRET`, set `WEBHOOK_SECRET`, and keep `PAYWAY_API_KEY` / `PAYWAY_MERCHANT_ID` server-side only.
2. **Enable HTTPS & Secure Cookies:** Serve behind TLS/HTTPS and set `COOKIE_SECURE=true` and `FRONTEND_URL` to your HTTPS domain.
3. **Restrict CORS & Disable Dev Helpers:** Set `CORS_ORIGIN` to your frontend origin(s), keep `ALLOW_MOCK_PAYMENTS=false` and `ENABLE_SWAGGER=false`, and do **not** run `backend/prisma/seed.ts` in production.
4. **Configure Payment & SMTP Credentials:** Set `PAYWAY_ENVIRONMENT=production` with live PayWay credentials and configure `SMTP_*` if sending transactional emails.
