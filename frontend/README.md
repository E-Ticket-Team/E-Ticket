# Universal E-Ticketing Platform — Frontend

React 18 + TypeScript single-page application built with Vite 6, React Router 6 (with `React.lazy` route-level code splitting), Tailwind CSS, and GSAP in an Ivory (`#FAFCFA`), Emerald (`#087F5B`), and Forest (`#064E3B`) design system.

## Features & Routes

### Public & Guest Flows
- **Home (`/`):** Spotlight hero, live event count, category quick links, and upcoming published events.
- **Event Catalog (`/events`):** Searchable, paginated catalog with category, status, date-range, and sort controls (`useDebounce`).
- **Event Details, Promo Preview & Waitlist (`/events/:id`):** Tier inventory breakdown, quantity selector, live promo code validation (`promosService.validate`), sold-out waitlist signup (`waitlistService`), and direct **guest checkout** or authenticated reservation.
- **For Business (`/organization`):** Organizer landing page showcasing event creation, atomic seat reservation, signed QR passes, and gate check-in workflows.
- **Checkout (`/checkout/:orderId`):** Live reservation countdown timer, promo discount summary, `$0.00` free confirmation (`confirmFreeOrder`), guest order token support (`?token=` / `localStorage`), **ABA PayWay Checkout** (`usePayWayPlugin` loading `checkout2-0.js`, `?payway_return=1`, `?payway_cancel=1`, `?tran_id=`, server-side `/verify`), `MockPaymentProvider` fallback, order cancellation/refund, and instant QR ticket pass rendering.

### Standalone Authentication Flows
- **Sign In (`/login`):** Email/password login, 1-click Quick Role Access demo pills (`ADMIN`, `ORGANIZER`, `SCANNER`, `CUSTOMER`), and Google Sign-In (`useGoogleAuth`).
- **Register (`/register`, `/register/organization`):** Customer and Organization sign-up pages with optional Google Sign-In.

### Authenticated Customer Flows
- **My Tickets (`/my-tickets`):** Digital QR boarding passes (`TicketPassCard`) with full-screen modal view, **PNG pass export**, print support, and **Ticket Transfer** (transfer a `VALID` ticket by recipient email with QR rotation).
- **My Account (`/my-account`):** Profile summary and order history with status badges and checkout/cancellation actions.
- **Ticket Inspection (`/tickets`, `/tickets/:code`):** Authorized ticket lookup for ticket owners, event organizers, assigned scanners, and admins.

### Standalone SaaS Workspaces
- **Gate Scanner (`/scanner`, `/organizer/scanner`):** Event-scoped QR check-in workspace (`SCANNER`, `ORGANIZER`, `ADMIN`) supporting continuous & single browser camera scanning (`BarcodeDetector` with `jsqr` fallback), manual code entry, and live scan history.
- **Organizer Studio (`/organizer`, `/organizer/events`, `/organizer/events/new`, `/organizer/events/:id/edit`, `/organizer/events/:id/analytics`, `/organizer/orders`, `/organizer/attendees`, `/organizer/check-ins`, `/organizer/promos`, `/organizer/team`):**
  - Revenue KPIs (gross, refunded, net), donut & bar analytics charts, per-event analytics + waitlist view, promo code management, **CSV exports** (orders & attendees), searchable buyers list, event & ticket tier CRUD, attendee/check-in tables, and gate staff (`SCANNER`) creation/assignment.
- **System Admin Console (`/admin`, `/admin/events`, `/admin/users`, `/admin/orders`, `/admin/tickets`, `/admin/audit`):**
  - Platform-wide KPIs, revenue & breakdown charts, event moderation, user & role creation/suspension/role updates, order refunds, PayWay `tranId`/`apv`/Sync Status monitoring, ticket monitoring, and security **Audit Logs**.

## Running Locally

1. Ensure the backend API is running on `http://localhost:4000` (see `../README.md`).
2. Optionally create `frontend/.env` from `frontend/.env.example`:
   - `VITE_API_BASE_URL` — Leave empty in development to use the Vite proxy (`/api` and `/health` -> `http://localhost:4000`), or set to your deployed backend origin.
   - `VITE_GOOGLE_CLIENT_ID` — Optional Google OAuth 2.0 Web Client ID (also fetched dynamically from `GET /api/v1/auth/google/config`).
   - *(Note: ABA PayWay keys are strictly server-side — never place `PAYWAY_*` secrets in `VITE_*` variables.)*
3. `vite.config.ts` sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` on the dev server to support Google Identity Services popups and ABA PayWay modal flows.
4. Install dependencies and start the Vite development server:

```bash
cd frontend
npm install
npm run dev
```

5. Open [http://localhost:5173](http://localhost:5173).

## Testing, Typecheck & Build

```bash
npm run typecheck   # tsc -b --noEmit
npm test            # Vitest + React Testing Library (2 files, 29 tests)
npm run build       # tsc -b && vite build (code-split vendor & route chunks)
```
