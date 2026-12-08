# meg
Mindful EATS AND GOODS LIMITED

---

# MEG Freight

Nigeria → USA air freight platform: item checker, booking with declarations, cargo intake and weighing,
compliance queue, payment verification, box-number assignment, public tracking, plus the sea-freight,
MEG Farms and worldwide (DHL) modules. Built from `docs/MEG Digital Platform UserStories.docx`.

**Stack:** TanStack Start (React 19) · Vite · Tailwind v4 · Better Auth · Postgres (embedded PGlite locally, any Postgres in production).

## Quick start

```bash
nvm use            # Node 22 (see .nvmrc)
npm install
npm run dev        # http://localhost:8080
```

No database setup is needed: in dev the app uses an embedded Postgres that stores its files in `.data/`
and applies `migrations/` automatically. Accounts and bookings **survive restarts**; wipe them with
`npm run db:reset`.

### First run

1. Open `/login` and create an account. **The first account on an empty database becomes super admin**
   and can open **Operations** (`/ops`). Every account after that is a customer.
2. In **Operations → Control → Staff**, invite staff by email and role. A staff member gets their role when
   they register with that email.
3. Book as a customer (use a second account, or on an empty Shipments page click *Load a sample Lagos → Houston
   booking* — first save a phone number and tick "confirmed" under Account), then work the shipment through
   intake → compliance → payment → box ID in Operations.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on `0.0.0.0:8080` (reads `.env`) |
| `npm run check` | Typecheck + lint + unit tests (run before committing) |
| `npm test` | App unit tests (pricing, roles, phone/keyword rules, auth gates…) |
| `npm run typecheck` / `npm run lint` | Types / ESLint |
| `npm run build` | Production build (Nitro, Vercel preset) |
| `npm run db:reset` | Delete the local database |
| `npm run test:platform` | Tests for the Grok sandbox scaffolding (see below) |

VS Code: open the folder, accept the recommended extensions, and use **Terminal → Run Task** (Dev server,
Check all, Reset local database) or the *Dev server + Chrome* launch config.

## Project layout

```
src/routes/            Pages (file-based routing)
  index, checker, track, terms, login     public
  app/*                                   customer: shipments, book, addresses, farms, account
  ops/*                                   staff: queue, jobs/:id, finance, sea, farms, control
src/lib/meg/api.ts     All server functions (data access, permissions, audit logging)
src/lib/meg/logic.ts   Pure business rules: pricing, rate bands, role capabilities, phone/keyword rules
src/lib/meg/logic.test.ts   Unit tests for the above
src/lib/auth/          Better Auth wiring        src/lib/db.ts   Postgres (PGlite or DATABASE_URL)
migrations/            SQL schema + seed data (applied automatically)
docs/                  User-stories document, archived Grok sandbox notes
```

Roles and what they can do are defined in one place: `capsFor()` in `src/lib/meg/logic.ts`.
Every staff server function checks a capability and writes to `audit_logs`.

## Configuration

Copy `.env.example` → `.env` (a local `.env` is included). The important ones:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Production Postgres. Unset = embedded PGlite. |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Required in production. |
| `GROK_PREVIEW_CLIENT_SECRET` | Optional server-only secret for Grok live-preview OAuth; never commit it. |
| `MEG_BOOTSTRAP_ADMIN_EMAIL` | Only this email may claim the first super-admin account. **Set this before going live.** |
| `VITE_SOCIAL_LOGIN` | `false` hides the Google/X buttons (they need the Grok auth broker). |
| `PGLITE_DATA_DIR` | Local DB folder, or `memory` for a throwaway DB. |

## Before going live

These are gaps in the app as delivered — none are bugs in what exists, but the user stories need them:

- **Email verification and password reset (MEG-002).** Nothing sends email yet, so signup is unverified.
  Because staff invites are matched by email address, anyone who registers with an invited address gets that
  role. Add a mail provider + Better Auth `emailVerification` and only redeem invites for verified emails
  (`ensureProfile` in `api.ts`) before inviting real staff on a public site.
- **Notifications are in-app only.** Customer/recipient email and SMS alerts (MEG-037, MEG-039) are not sent.
- **Payments are verified manually** by finance (MEG-031); there is no Paystack/Flutterwave integration.
- **Set `MEG_BOOTSTRAP_ADMIN_EMAIL`** so the first visitor to a fresh production database cannot claim super admin.
- Fonts load from Google Fonts; self-host them if you need the site to work offline or without third-party requests.

## Grok sandbox files

The project was generated in the Grok App Builder. These pieces are platform scaffolding and are safe to
ignore locally, but keep them if you redeploy there: `.grok/`, `server/`, `scripts/grok-*`, `public/__grok/`,
`src/components/preview-host-bridge.tsx`. The original agent instructions are archived in
`docs/grok-sandbox/`. `npm run test:platform` exercises that scaffolding; several of those tests fail by
design on this customised project (they assert the pristine template — auth off, default share card,
`AGENTS.md` at the repo root), so they are not part of `npm test`.

