# System & Database Architecture — Universal E-Ticketing Platform

This document describes the end-to-end system architecture, PostgreSQL database schema, NestJS backend modules, React SPA workspace structure, and core runtime flows derived directly from the repository (`frontend/`, `backend/`, and `docker-compose.yml`).

---

## 1. High-Level System Architecture

The platform follows a containerized **3-tier client-server architecture** connected over an isolated Docker bridge network (`eticket-network`):

- **Presentation Tier (`frontend/`):** React 18.3 + TypeScript SPA built with Vite 6 (`React.lazy` route code splitting), React Router 6 (`BrowserRouter`), Tailwind CSS 3.4, and GSAP, served by **Nginx 1.27 Alpine** (`frontend/nginx.conf`) in production (or Vite Dev Server on port `5173` locally).
- **Application Tier (`backend/`):** Modular **NestJS 10** REST API (`trust proxy = 1`) exposing `/api/v1/*`, `/health`, `/`, and Swagger OpenAPI docs at `/api/docs` (disabled in `production` unless `ENABLE_SWAGGER=true`), secured with `helmet`, `cookie-parser`, `@nestjs/throttler`, dual `HttpOnly` cookie + Bearer JWT authentication, optional Google OAuth 2.0 (`google-auth-library`), **ABA PayWay Checkout** (`PayWayService`), and optional SMTP notifications (`nodemailer`).
- **Data Tier (`postgres`):** **PostgreSQL 16 Alpine** accessed exclusively through **Prisma ORM 5 (`@prisma/client`)**, backed by 5 versioned SQL migrations (`backend/prisma/migrations/`) and persistent volume `eticket_postgres_data`.

```mermaid
flowchart LR
    Client["Client Browser / Gate Camera Scanner"]
    Google["Google OAuth 2.0 / GIS"]
    PayWay["ABA PayWay Gateway"]
    SMTP["SMTP Mail Relay (Optional)"]

    subgraph DockerNetwork["Docker Network: eticket-network"]
        Nginx["Frontend Container (Nginx :80 -> Host :3000)"]
        API["Backend Container (NestJS API :4000)"]
        DB[("PostgreSQL 16 (:5432)")]
        Vol[("Volume: eticket_postgres_data")]
    end

    Client -->|"HTTP :3000 (SPA, /api/*, /health)"| Nginx
    Client -.->|"Google Identity Services"| Google
    Client -.->|"PayWay checkout2-0.js Modal"| PayWay
    Client -.->|"Direct API / Swagger (:4000)"| API
    Nginx -->|"Static React Bundle (SPA fallback)"| Nginx
    Nginx -->|"Proxy /api/* & /health"| API
    API -.->|"Verify ID / Access Token"| Google
    API -.->|"check-transaction-2 (HMAC-SHA512)"| PayWay
    API -.->|"Transactional Emails (nodemailer)"| SMTP
    API -->|"Prisma ORM (TCP :5432)"| DB
    DB --- Vol
```

### Runtime Environments

| Mode | Frontend Entry | Backend Entry | API Proxying |
|---|---|---|---|
| **Production (Docker Compose)** | `http://localhost:3000` (Nginx `:80`) | `http://localhost:4000` (`eticket-backend`) | Nginx (`frontend/nginx.conf`) proxies `/api/` and `/health` to `http://backend:4000` |
| **Local Development (Vite + Nest)** | `http://localhost:5173` (Vite Dev Server) | `http://localhost:4000` (`npm run start:dev`) | Vite dev proxy forwards `/api` and `/health` to `http://localhost:4000` |

---

## 2. Database Architecture & Schema Design

The database schema is defined in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) with five versioned migrations under `backend/prisma/migrations/`:
1. `20261121154357_upgrade_ticketing_lifecycle`
2. `20261121170000_add_google_oauth`
3. `20261121180000_add_guest_checkout_orders`
4. `20261205150000_add_payway_checkout_fields`
5. `20261212120000_add_promos_waitlist_audit_transfer`

All primary keys use **UUID v4** (`@default(uuid())`) and monetary values use **`DECIMAL(10, 2)`** paired with integer minor-unit calculations (`backend/src/common/utils/money.util.ts`).

### 2.1 Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ EVENTS : "organizes (organizerId)"
    USERS ||--o{ ORDERS : "places (userId, optional)"
    USERS ||--o{ TICKETS : "owns via transfer (ownerUserId)"
    USERS ||--o{ EVENT_SCANNERS : "assigned to gate (userId)"
    USERS ||--o{ TICKETS : "checks in (checkedInById)"
    USERS ||--o{ PROMO_CODES : "creates (createdById)"
    USERS ||--o{ AUDIT_LOGS : "acts in (actorId)"
    EVENTS ||--o{ TICKET_TYPES : "defines (eventId, Cascade)"
    EVENTS ||--o{ EVENT_SCANNERS : "authorizes (eventId, Cascade)"
    EVENTS ||--o{ PROMO_CODES : "scopes (eventId, Cascade)"
    EVENTS ||--o{ WAITLIST_ENTRIES : "queues (eventId, Cascade)"
    TICKET_TYPES ||--o{ ORDER_ITEMS : "quoted by (ticketTypeId)"
    TICKET_TYPES ||--o{ TICKETS : "grants (ticketTypeId)"
    TICKET_TYPES ||--o{ WAITLIST_ENTRIES : "tracks sold-out (Cascade)"
    PROMO_CODES ||--o{ ORDERS : "discounts (promoCodeId)"
    ORDERS ||--o{ ORDER_ITEMS : "reserves (orderId, Cascade)"
    ORDERS ||--o{ PAYMENTS : "settles (orderId, Cascade)"
    ORDERS ||--o{ TICKETS : "issues (orderId, Cascade)"

    USERS {
        uuid id PK
        string email UK
        string password "Nullable (Google OAuth)"
        string googleId UK "Nullable"
        string avatarUrl "Nullable"
        string firstName
        string lastName
        string organizationName
        string phoneNumber
        enum role "ADMIN | ORGANIZER | CUSTOMER | SCANNER"
        boolean isActive "Default true"
    }

    EVENTS {
        uuid id PK
        string title
        string category
        string venue
        string location
        datetime startDate
        datetime endDate
        enum status "DRAFT | PUBLISHED | CANCELLED | COMPLETED"
        uuid organizerId FK
    }

    TICKET_TYPES {
        uuid id PK
        uuid eventId FK
        string name
        decimal price "DECIMAL(10,2)"
        int totalQuantity
        int remainingQuantity
    }

    ORDERS {
        uuid id PK
        uuid userId FK "Nullable (Guest)"
        string guestName
        string guestEmail
        string guestPhone
        string guestTokenHash
        uuid promoCodeId FK "Nullable"
        decimal discountAmount "DECIMAL(10,2)"
        decimal totalAmount "DECIMAL(10,2)"
        string currency "Default USD"
        enum status "PENDING | PAID | CANCELLED | REFUNDED | EXPIRED"
        string paymentReference
        datetime expiresAt
        datetime paidAt
        datetime cancelledAt
        boolean inventoryReleased "Default false"
    }

    ORDER_ITEMS {
        uuid id PK
        uuid orderId FK
        uuid ticketTypeId FK
        int quantity
        decimal unitPrice "DECIMAL(10,2)"
        decimal subtotal "DECIMAL(10,2)"
    }

    PAYMENTS {
        uuid id PK
        uuid orderId FK
        enum provider "MOCK | KHQR | PAYWAY"
        decimal amount "DECIMAL(10,2)"
        string currency
        enum status "PENDING | SUCCEEDED | FAILED | REFUNDED"
        string idempotencyKey UK
        string providerReference UK
        string tranId UK "Nullable (PayWay)"
        string apv "Nullable (PayWay)"
        string gatewayStatusCode
        string gatewayStatusText
        string reqTime
    }

    TICKETS {
        uuid id PK
        uuid orderId FK
        uuid ticketTypeId FK
        string ticketCode UK
        string qrTokenHash UK
        uuid ownerUserId FK "Nullable (Transferred)"
        string transferredToEmail
        datetime transferredAt
        enum status "VALID | USED | CANCELLED"
        datetime usedAt
        uuid checkedInById FK
    }

    EVENT_SCANNERS {
        uuid id PK
        uuid eventId FK
        uuid userId FK
        datetime assignedAt
    }

    PROMO_CODES {
        uuid id PK
        string code UK
        uuid eventId FK "Nullable (Global or Event)"
        enum discountType "PERCENTAGE | FIXED"
        decimal discountValue "DECIMAL(10,2)"
        int maxUses
        int usedCount
        datetime expiresAt
        boolean isActive
        uuid createdById FK
    }

    WAITLIST_ENTRIES {
        uuid id PK
        uuid eventId FK
        uuid ticketTypeId FK
        string email
        string name
        datetime notifiedAt
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actorId FK "Nullable"
        string action
        string entityType
        string entityId
        json metadata
        datetime createdAt
    }
```

### 2.2 Table Summary (11 Models)

- **`users` (`User`):** Platform accounts (`ADMIN`, `ORGANIZER`, `CUSTOMER`, `SCANNER`), optional `googleId`/`avatarUrl`, `isActive` suspension flag.
- **`events` (`Event`):** Event metadata, schedule, `EventStatus`, and owning `organizerId`.
- **`ticket_types` (`TicketType`):** Tier pricing (`DECIMAL(10,2)`) and inventory (`totalQuantity`, `remainingQuantity`).
- **`orders` (`Order`):** Authenticated (`userId`) or guest (`guestName`, `guestEmail`, `guestPhone`, `guestTokenHash`), `promoCodeId`, `discountAmount`, `totalAmount`, `OrderStatus`, `expiresAt`, and `inventoryReleased` guard.
- **`order_items` (`OrderItem`):** Snapshots `unitPrice`, `quantity`, and `subtotal` at reservation time.
- **`payments` (`Payment`):** Tracks `provider` (`MOCK` | `KHQR` | `PAYWAY`), `PaymentStatus`, `idempotencyKey`, `providerReference`, PayWay `tranId`, `apv`, `gatewayStatusCode`, `gatewayStatusText`, `reqTime`, and sanitized `metadata`.
- **`tickets` (`Ticket`):** Unique `ticketCode` (`TKT-...`), unique SHA-256 `qrTokenHash`, `ownerUserId` / `transferredToEmail` / `transferredAt` for ticket transfers, `TicketStatus`, `usedAt`, and `checkedInById`.
- **`event_scanners` (`EventScanner`):** Maps authorized `SCANNER` users to events (`@@unique([eventId, userId])`).
- **`promo_codes` (`PromoCode`):** Discount rules (`PERCENTAGE` or `FIXED`), optional `eventId` scope, `maxUses`, `usedCount`, `expiresAt`, and `isActive`.
- **`waitlist_entries` (`WaitlistEntry`):** Sold-out tier waitlist signups (`@@unique([ticketTypeId, email])`) with `notifiedAt`.
- **`audit_logs` (`AuditLog`):** Security and operational audit trail (`actorId`, `action`, `entityType`, `entityId`, `metadata`, `createdAt`).

### 2.3 Seed Data Reference (`backend/prisma/seed.ts`)

Running `npm run prisma:seed` upserts deterministic development records:
- **Users** (all password `Password123!`): `admin@eticket.com` (`ADMIN`), `organizer@eticket.com` (`ORGANIZER`), `customer@eticket.com` (`CUSTOMER`), `scanner@eticket.com` (`SCANNER`).
- **Events:** 6 `PUBLISHED` events with local banner images under `frontend/public/banners/`, 12 ticket tiers, and `EventScanner` access granted to `scanner@eticket.com`.
- **Order & Ticket:** `PAID` order `d0000000-...-0001` (`$99.00`, `MOCK-SEED-998822`) with valid ticket **`TKT-2026-VIP-001`**.

---

## 3. Application Layer Architecture

### 3.1 Backend Module Architecture (`backend/src/`)

`AppModule` composes global config validation (`ConfigModule` + `env.validation.ts`), global rate limiting (`ThrottlerModule` / `ThrottlerGuard` at 200 req/min), global `PrismaModule`, global `NotificationsModule`, global `AuditModule`, and 10 feature modules:

| Module | Responsibility |
|---|---|
| `HealthModule` | `GET /health` executing `SELECT 1` latency check via `PrismaService.checkHealth()` |
| `AuthModule` | Cookie + Bearer JWT authentication, customer/organizer registration, Google OAuth 2.0 verification, guards |
| `EventsModule` | Paginated discovery, categories, owner/admin CRUD, deletion guard when orders/tickets exist |
| `TicketsModule` | Ticket tier CRUD, wallet (`GET /my`), scanner events, ticket transfer with QR rotation (`POST /:id/transfer`), atomic gate validation |
| `OrdersModule` | `Serializable` inventory reservation, guest tokens, promo discount application, `$0` free confirmation (`POST /:id/confirm-free`), expiration & refunds |
| `PaymentsModule` | `MockPaymentProvider` (gated in production), `PayWayService` + `PayWayHttpClient`, idempotency, HMAC webhooks |
| `PromosModule` | Promo code preview (`POST /promos/validate`) and organizer/admin CRUD (`GET/POST /promos`, `PATCH /promos/:id`) |
| `WaitlistModule` | Sold-out tier waitlist signup (`POST /events/:eventId/waitlist`) and organizer listing |
| `OrganizerModule` | Revenue analytics, buyers list, CSV exports (`csv.util.ts`), attendees/check-ins, and `SCANNER` team management |
| `AdminModule` | Platform KPIs, user/role CRUD & suspension, admin order refunds (`POST /orders/:id/refund`), PayWay monitoring, tickets & audit logs |
| `NotificationsModule` | Transactional emails via `nodemailer` SMTP (order receipt, ticket transfer, waitlist notification; logs safely when SMTP unset) |
| `AuditModule` | Persistent security & operations logging into `audit_logs` |

### 3.2 Frontend Application Architecture (`frontend/src/`)

The frontend SPA uses `BrowserRouter` with `React.lazy` + `Suspense` route-level code splitting across three layout shells:

1. **Standalone Auth Pages** (no header/footer): `/login`, `/register`, `/register/organization`
2. **Public & Customer Layout (`Layout` + `Navbar` + `Footer`):**
   - Public & Guest Checkout: `/`, `/events`, `/events/:id`, `/organization`, `/checkout/:orderId`
   - Authenticated Customer / Organizer / Admin (`ProtectedRoute`): `/my-account`, `/my-tickets` (PNG export + ticket transfer), `/tickets`, `/tickets/:code`
3. **Standalone SaaS Workspaces (`DashboardShellLayout` / `OrganizerWorkspaceLayout`):**
   - Gate Scanner (`SCANNER`, `ORGANIZER`, `ADMIN`): `/scanner`, `/organizer/scanner` (single & continuous QR scan)
   - Organizer Studio (`ORGANIZER`, `ADMIN`): `/organizer`, `/organizer/events`, `/organizer/events/new`, `/organizer/events/:id/edit`, `/organizer/events/:id/analytics`, `/organizer/orders`, `/organizer/attendees`, `/organizer/check-ins`, `/organizer/promos`, `/organizer/team`
   - Admin Console (`ADMIN`): `/admin`, `/admin/events`, `/admin/users`, `/admin/orders`, `/admin/tickets`, `/admin/audit`

---

## 4. Core End-to-End Flows

### 4.1 Authentication & Google OAuth Flow

```mermaid
sequenceDiagram
    actor User
    participant API as AuthController / AuthService
    participant Google as Google OAuth / TokenInfo
    participant DB as PostgreSQL (users)

    alt Email / Password Login or Register
        User->>API: POST /api/v1/auth/login (or /register/customer, /register/organization)
        API->>DB: Lookup / create user (bcrypt 10 rounds)
    else Google Sign-In
        User->>API: POST /api/v1/auth/google { credential | accessToken, accountType? }
        API->>Google: Verify ID token or accessToken
        Google-->>API: Verified sub (googleId), email, name, picture
        API->>DB: Find by googleId or email; create CUSTOMER/ORGANIZER if new
    end

    API->>API: Check isActive !== false & sign JWT { sub, email, role }
    API-->>User: Set HttpOnly cookie (eticket_access_token) + return { user, accessToken, tokenType, expiresIn }
```

### 4.2 Guest & Authenticated Checkout, Promos, ABA PayWay & Free Confirmation

```mermaid
sequenceDiagram
    actor Buyer as Customer / Guest
    participant Orders as OrdersService
    participant PayWay as PayWayService
    participant Gateway as ABA PayWay
    participant DB as PostgreSQL

    Buyer->>Orders: POST /api/v1/orders { items, promoCode?, guestName?, guestEmail? }
    Orders->>DB: Serializable TX: decrement remainingQuantity, apply PromoCode, create Order (PENDING)
    Orders-->>Buyer: 201 Order (+ plaintext guestToken once for guest orders)

    alt Total == $0.00 (100% Promo)
        Buyer->>Orders: POST /api/v1/orders/:id/confirm-free
        Orders->>DB: Mark PAID & issue ETK1 Tickets + send email
    else ABA PayWay Checkout
        Buyer->>PayWay: POST /api/v1/payments/payway/prepare { orderId, currency }
        PayWay->>DB: Create PENDING Payment (provider: PAYWAY, tranId, reqTime)
        PayWay-->>Buyer: Signed PayWay form payload (no API key exposed)
        Buyer->>Gateway: Launch checkout2-0.js modal & complete payment
        Buyer->>PayWay: POST /api/v1/payments/payway/verify { orderId, tranId }
        PayWay->>Gateway: POST check-transaction-2 (HMAC-SHA512 signed)
        Gateway-->>PayWay: { status: { code: "00" }, data: { payment_status: "APPROVED", apv, total_amount } }
        PayWay->>DB: TX: Verify amount/currency -> PAID Order, SUCCEEDED Payment, issue ETK1 Tickets
    else Mock Payment (Dev / ALLOW_MOCK_PAYMENTS=true)
        Buyer->>PayWay: POST /api/v1/orders/:id/payment { provider: "MOCK", simulateOutcome }
        PayWay->>DB: TX: Mark Order PAID & issue ETK1 Tickets
    end
```

### 4.3 Ticket Transfer & Gate Validation

```mermaid
stateDiagram-v2
    [*] --> VALID : Issued when Order becomes PAID (or transferred with rotated code & QR)
    VALID --> USED : POST /api/v1/tickets/validate (atomic updateMany, sets usedAt & checkedInById)
    VALID --> CANCELLED : Paid unused order refunded/cancelled
    USED --> USED : Repeat or concurrent scan rejected (409 Conflict)
    CANCELLED --> CANCELLED : Scan rejected (400 Bad Request)
```

- **Transfer (`POST /api/v1/tickets/:id/transfer`):** Verifies caller ownership (`ownerUserId`, `order.userId`, or matching email), requires `ticket.status === 'VALID'`, generates a brand-new `ticketCode` and `ETK1.` `qrTokenHash`, updates `ownerUserId` / `transferredToEmail` / `transferredAt`, logs an `AuditLog`, and emails both parties.
- **Gate Validation (`POST /api/v1/tickets/validate`):** Verifies event authorization (`ADMIN`, event `ORGANIZER`, or assigned `EventScanner`), validates `ETK1.` signature when scanned, and atomically executes `tx.ticket.updateMany({ where: { id: ticket.id, status: 'VALID' }, data: { status: 'USED', usedAt, checkedInById } })`.
