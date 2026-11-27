# Invoicing app (Information Factor s.r.o.)

## Purpose
Single-user invoicing for a small Czech company, replacing paid SaaS.
Priorities: correctness > privacy > design > features.

## Supplier
Information Factor s.r.o., IČO 07861664, Husovo náměstí 14, 253 01 Hostivice.
Register: C 308899, Městský soud v Praze. VAT status: non-payer.

## Stack
Next.js 15 (App Router, TypeScript strict), Drizzle ORM, Tailwind 4, @react-pdf/renderer, Vitest.
Database: embedded PGlite in `./data` when `DATABASE_URL` is empty, PostgreSQL otherwise (Docker Compose, VPS, Neon).
TypeScript is pinned to 5.x because Next 15 cannot read tsconfig paths with TypeScript 7.

## Layout
- `src/db` schema and connection; migrations in `drizzle/` (run `npm run db:generate` after schema changes)
- `src/lib` pure domain logic: money, numbering, bank/SPAYD, ARES, analytics, exports, PDF
- `src/lib/service.ts` all invoice mutations (drafts, issuing, payment, cancellation)
- `src/app/actions.ts` server actions; `src/app/api` downloads (PDF, ISDOC, exports) and ARES proxy
- `tests/` unit, service (in-memory PGlite) and PDF tests

## Domain rules (never break)
- Money is integer minor units (haléře, cents). No floats. Quantities are thousandths.
- Issued invoices are immutable. Only drafts can be edited or deleted. Cancelling keeps the number.
- Invoice numbers are gapless per calendar year and assigned inside the issue transaction.
- Issuing stores a snapshot of supplier and client data on the invoice. Never render issued invoices from live data.
- Non-payer mode: no VAT lines, footer "Dodavatel není plátcem DPH." VAT fields stay unused until the status changes.
- Invoice documents exist in Czech and English (`src/lib/labels.ts`). The app UI is Czech only.
- Turnover is tracked against the VAT registration thresholds in `src/lib/vat.ts`.
- Warn before invoicing a non-Czech client (identified-person risk for a non-payer).

## Integrations
- ARES REST API for IČO lookup, called server-side only.
- ČNB daily rate for EUR invoices, with manual override.
- Exports: Pohoda XML (dataPack 2.0), ISDOC 6.0.2 (validated against the XSD in tests), CSV, PDF ZIP.
- QR Platba (SPAYD) on every unpaid issued invoice with a bank account.

## Privacy and security
- No client data to third parties, no telemetry, no LLM calls in the app.
- Every page, server action and API route checks the session (`requireAuth` / `isAuthenticated`).
- Secrets only in environment variables or the database. Never commit `.env` or `data/`.
- Never use real client data in tests, fixtures, logs or screenshots.

## Workflow
- Run `npm test` and `npm run typecheck` before every commit. Add tests first for numbering, totals and exports.
- UI language: Czech. Code, comments, commits: English.
- Ask before adding dependencies or changing the data model.
