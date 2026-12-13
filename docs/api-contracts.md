# API Contracts — Universal E-Ticketing Platform

Base API prefix: `/api/v1` (except `/` and `/health`). Interactive Swagger documentation is available at `GET /api/docs` (in `production`, requires `ENABLE_SWAGGER=true`).

## Response Envelopes

### Success Envelope
Wrapped automatically by `TransformInterceptor` for all routes except `GET /health` and CSV download endpoints:
```json
{
  "success": true,
  "data": { "...": "..." },
  "timestamp": "2026-12-13T08:00:00.000Z"
}
```

### Error Envelope
Formatted by `AllExceptionsFilter` and `HttpExceptionFilter`:
```json
{
  "success": false,
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Detailed error message or validation array",
  "timestamp": "2026-12-13T08:00:00.000Z",
  "path": "/api/v1/auth/login",
  "method": "POST"
}
```

## Authentication & CORS Transport
Protected endpoints accept **either**:
- `HttpOnly` session cookie `eticket_access_token` (automatically set on login/register/Google auth and cleared on logout), **or**
- `Authorization: Bearer <accessToken>` header.

Guest order & payment endpoints accept a guest token via `x-guest-token: <guestToken>` header (allowed in CORS `allowedHeaders`) or `?token=<guestToken>` query parameter.

---

## 1. Root & Health

### `GET /`
Returns API metadata (`name`, `version`, `status`, `documentation`, `health`, `endpoints`).

### `GET /health`
Performs a PostgreSQL readiness probe (`SELECT 1`). Returns `200 OK` (unwrapped JSON) when healthy or `503 Service Unavailable` when PostgreSQL is unreachable:
```json
{
  "status": "ok",
  "timestamp": "2026-12-13T08:00:00.000Z",
  "uptime": 124,
  "environment": "development",
  "version": "1.0.0",
  "database": {
    "status": "up",
    "latencyMs": 3
  }
}
```

---

## 2. Authentication (`/api/v1/auth`)

| Method | Endpoint | Auth | Throttle | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register/customer` | Public | 10 / 60s | Register `CUSTOMER` (`email`, `password` min 6, `firstName`, `lastName`, optional `phoneNumber`) |
| `POST` | `/api/v1/auth/register/organization` | Public | 10 / 60s | Register `ORGANIZER` (`email`, `password` min 6, `organizationName`, optional `firstName`, `lastName`, `phoneNumber`) |
| `POST` | `/api/v1/auth/register` | Public | 10 / 60s | Unified registration restricted strictly to `role`: `CUSTOMER` \| `ORGANIZER` |
| `POST` | `/api/v1/auth/login` | Public | 15 / 60s | Email/password sign-in (`email`, `password`); returns `AuthResponseDto` & sets cookie |
| `GET` | `/api/v1/auth/google/config` | Public | Default | Returns `{ enabled: boolean, clientId: string \| null }` |
| `POST` | `/api/v1/auth/google` | Public | 15 / 60s | Sign in or register (`CUSTOMER` \| `ORGANIZER`) via Google `credential` (ID token) or `accessToken`, optional `accountType`, `organizationName` |
| `POST` | `/api/v1/auth/logout` | Public | Default | Clears `eticket_access_token` cookie; returns `{ loggedOut: true }` |
| `GET` | `/api/v1/auth/me` | JWT | Default | Returns `UserProfileDto` (no `password`) |
| `GET` | `/api/v1/auth/profile` | JWT | Default | Alias for `/api/v1/auth/me` |

---

## 3. Events (`/api/v1/events`)

| Method | Endpoint | Auth / Roles | Description |
|---|---|---|---|
| `GET` | `/api/v1/events/categories` | Public | Distinct categories of `PUBLISHED` events |
| `GET` | `/api/v1/events` | Optional JWT | Paginated event listing (`page`, `limit`, `search`, `category`, `status`, `startAfter`, `endBefore`, `sortBy` [`startDate`\|`createdAt`\|`title`], `sortOrder` [`asc`\|`desc`], `mine` boolean) |
| `GET` | `/api/v1/events/:id` | Optional JWT | Event details + organizer summary + ticket tiers (non-owners/guests only see `PUBLISHED` or `COMPLETED`) |
| `POST` | `/api/v1/events` | `ORGANIZER`, `ADMIN` | Create event (`title`, `venue`, `startDate`, `endDate`, optional `description`, `category`, `location`, `bannerUrl`, `status`) |
| `PATCH` | `/api/v1/events/:id` | Owner `ORGANIZER`, `ADMIN` | Update event fields or status |
| `DELETE` | `/api/v1/events/:id` | Owner `ORGANIZER`, `ADMIN` | Delete event (`204 No Content`; blocked with `409 Conflict` if orders or tickets exist) |

---

## 4. Tickets (`/api/v1/tickets`)

| Method | Endpoint | Auth / Roles | Description |
|---|---|---|---|
| `POST` | `/api/v1/tickets/types` | Owner `ORGANIZER`, `ADMIN` | Create ticket tier (`eventId`, `name`, `price`, `totalQuantity`, optional `description`) |
| `PATCH` | `/api/v1/tickets/types/:id` | Owner `ORGANIZER`, `ADMIN` | Update tier (`name`, `description`, `price`, `totalQuantity` — cannot drop below reserved/sold count) |
| `DELETE` | `/api/v1/tickets/types/:id` | Owner `ORGANIZER`, `ADMIN` | Delete unused tier (`204 No Content`; blocked if orders/tickets exist) |
| `GET` | `/api/v1/tickets/types/event/:eventId` | Optional JWT | List ticket tiers for an event |
| `GET` | `/api/v1/tickets/my` | JWT | List all issued digital tickets owned by the current user (including transferred-in tickets, with derived `qrPayload`) |
| `GET` | `/api/v1/tickets/scanner/events` | `ADMIN`, `ORGANIZER`, `SCANNER` | List events the caller is authorized to scan |
| `GET` | `/api/v1/tickets/:code` | JWT (Owner / Event Organizer / Assigned Scanner / Admin) | Retrieve ticket pass details and `qrPayload` |
| `POST` | `/api/v1/tickets/validate` | `ADMIN`, `ORGANIZER`, `SCANNER` | Throttle 60 / 60s. Validates `ticketCode` (raw code or `ETK1.` payload) and optional `eventId` atomically (`409` if already `USED`) |
| `POST` | `/api/v1/tickets/:id/transfer` | JWT (Ticket Owner) | Throttle 15 / 60s. Transfers a `VALID` ticket to `recipientEmail`, rotating `ticketCode` and `qrTokenHash` |

---

## 5. Orders (`/api/v1/orders`)

| Method | Endpoint | Auth / Access | Throttle | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/orders` | Optional JWT (User or Guest; `SCANNER` blocked) | 20 / 60s | Atomically reserves inventory (`items: [{ ticketTypeId, quantity }]`, optional `promoCode`). Guests must supply `guestName`, `guestEmail` (optional `guestPhone`), receiving a one-time `guestToken` |
| `GET` | `/api/v1/orders` | JWT | Default | List authenticated user's orders (auto-expires stale `PENDING` orders) |
| `GET` | `/api/v1/orders/:id` | Owner JWT, Admin, or `x-guest-token` / `?token=` | Default | Retrieve order details, `items`, `payments`, and `tickets` |
| `POST` | `/api/v1/orders/:id/cancel` | Owner JWT, Admin, or `x-guest-token` / `?token=` | 20 / 60s | Cancel a `PENDING` order or refund an unused `PAID` order (`reason` optional) and atomically release inventory |
| `POST` | `/api/v1/orders/:id/confirm-free` | Owner JWT, Admin, or `x-guest-token` / `?token=` | 20 / 60s | Confirms a `$0.00` order (e.g. after a 100% promo code) and issues QR passes |

---

## 6. Payments & ABA PayWay (`/api/v1`)

| Method | Endpoint | Auth / Access | Throttle | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/orders/:id/payment` | Owner JWT, Admin, or `x-guest-token` / `?token=` | 20 / 60s | Process dev/QA payment (`provider`: `MOCK`, optional `idempotencyKey`, `simulateOutcome`: `SUCCEEDED` \| `FAILED`). Disabled in `production` unless `ALLOW_MOCK_PAYMENTS=true` |
| `GET` | `/api/v1/orders/:id/payment` | Owner JWT, Admin, or `x-guest-token` / `?token=` | Default | Retrieve order payment status and attempt history |
| `POST` | `/api/v1/payments/webhook` | Public + `x-webhook-signature` HMAC-SHA256 | Default | Idempotent webhook verifying HMAC-SHA256(`${orderId}:${providerReference}:${status}`) against `WEBHOOK_SECRET` (or `QR_SIGNING_SECRET`) |
| `POST` | `/api/v1/payments/payway/prepare` | Optional JWT or `x-guest-token` | 15 / 60s | Prepares signed ABA PayWay Checkout request from catalog prices (`orderId` or `items[]`, optional `currency`, buyer/guest details, `idempotencyKey`) |
| `POST` | `/api/v1/payments/payway/verify` | Owner JWT, Event Organizer, Admin, or `x-guest-token` | 30 / 60s | Verifies transaction server-side via ABA PayWay `check-transaction-2` (`orderId`, optional `tranId`) and fulfills order idempotently on `APPROVED` (`00`) |
| `POST` | `/api/v1/payments/payway/callback` | Public | 60 / 60s | Receives ABA PayWay pushback (`tran_id`, optional `apv`, `status`, `return_params`) and verifies status server-side via `check-transaction-2` |

---

## 7. Promo Codes (`/api/v1/promos`)

| Method | Endpoint | Auth / Roles | Throttle | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/promos/validate` | Optional JWT | 30 / 60s | Preview promo discount and updated total before checkout |
| `GET` | `/api/v1/promos` | `ORGANIZER`, `ADMIN` | Default | List promo codes managed by the organizer or admin |
| `POST` | `/api/v1/promos` | `ORGANIZER`, `ADMIN` | Default | Create a `PERCENTAGE` or `FIXED` promo code (`code`, optional `eventId`, `maxUses`, `expiresAt`) |
| `PATCH` | `/api/v1/promos/:id` | `ORGANIZER`, `ADMIN` | Default | Update promo status (`isActive`), limits, or expiration |

---

## 8. Waitlist (`/api/v1`)

| Method | Endpoint | Auth / Roles | Throttle | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/events/:eventId/waitlist` | Public | 20 / 60s | Join waitlist (`ticketTypeId`, `email`, optional `name`) for a sold-out event ticket tier |
| `GET` | `/api/v1/organizer/events/:eventId/waitlist` | Owner `ORGANIZER`, `ADMIN` | Default | List waitlist signups for an owned event |

---

## 9. Organizer Studio & Team (`/api/v1/organizer`)

All routes require `JWT` and role `ORGANIZER` or `ADMIN` (scoped to organizer's own events unless `ADMIN`).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/organizer/dashboard` | Summary metrics (`grossRevenue`, `refundedAmount`, `netRevenue`, `ticketsSold`, `totalCheckIns`, `checkInRate`), `salesOverTime`, and `eventBreakdown` |
| `GET` | `/api/v1/organizer/orders` | Orders referencing the organizer's events (queryable with `OrganizerQueryOrdersDto`) |
| `GET` | `/api/v1/organizer/orders/export` | Download organizer orders as formula-safe UTF-8 CSV (`organizer-orders.csv`) |
| `GET` | `/api/v1/organizer/events/:eventId/analytics` | Per-event sales, tier distribution, and check-in analytics |
| `GET` | `/api/v1/organizer/events/:eventId/attendees` | Filterable attendee/ticket list (`?search=`, `?ticketTypeId=`, `?status=`) |
| `GET` | `/api/v1/organizer/events/:eventId/attendees/export` | Download event attendees & check-in statuses as formula-safe UTF-8 CSV |
| `GET` | `/api/v1/organizer/events/:eventId/check-ins` | Gate check-in audit log for an event |
| `GET` | `/api/v1/organizer/events/:eventId/scanners` | List `SCANNER` accounts assigned to an event |
| `POST` | `/api/v1/organizer/events/:eventId/scanners` | Assign existing `SCANNER` account by `email` |
| `DELETE` | `/api/v1/organizer/events/:eventId/scanners/:userId` | Revoke scanner assignment (`204 No Content`) |
| `GET` | `/api/v1/organizer/team` | List all gate staff and their assigned events across the organizer's events |
| `POST` | `/api/v1/organizer/team` | Assign an existing `SCANNER` or create a new `SCANNER` user (`email`, optional `firstName`, `lastName`, `password` min 8, `eventIds[]`) |
| `DELETE` | `/api/v1/organizer/team/:userId` | Revoke gate access across all organizer events (or single `?eventId=`) (`204 No Content`) |

---

## 10. System Admin (`/api/v1/admin`)

All routes require `JWT` and role `ADMIN`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/v1/admin/overview` | Platform-wide counts (`users.byRole`, `events`, `orders`, `tickets`) and 14-day `salesOverTime` |
| `GET` | `/api/v1/admin/users` | Paginated user directory (`page`, `limit`, `role`, `search`) |
| `POST` | `/api/v1/admin/users` | Create a user with any `Role` (`ADMIN`, `ORGANIZER`, `CUSTOMER`, `SCANNER`) |
| `PATCH` | `/api/v1/admin/users/:id` | Update `role` or `isActive` (blocks self-suspension and self-demotion; writes `AuditLog`) |
| `GET` | `/api/v1/admin/orders` | Paginated platform orders (`page`, `limit`, `status`, `search`; includes PayWay `tranId` & `apv`) |
| `POST` | `/api/v1/admin/orders/:id/refund` | Refund a `PAID` order or cancel a `PENDING` order as administrator (`reason` optional; writes `AuditLog`) |
| `GET` | `/api/v1/admin/tickets` | Paginated platform tickets (`page`, `limit`, `status`, `search`) |
| `GET` | `/api/v1/admin/audit-logs` | Paginated security & operations audit logs (`page`, `limit`, `action`, `entityType`, `search`) |
