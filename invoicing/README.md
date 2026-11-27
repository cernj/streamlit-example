# Fakturace

Self-hosted invoicing for a small Czech company (non-payer of VAT): clients from ARES, Czech and English PDF invoices
with QR Platba, revenue analytics, and exports for the accountant (Pohoda XML, ISDOC 6.0.2, CSV, PDF).

## Run locally (no database to install)

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

Data is stored in `./data` (embedded Postgres). **Back up this folder.** On first start you choose a password,
then fill in the company profile under Nastavení.

For development use `npm run dev`.

## Run with Docker Compose (app + PostgreSQL)

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
docker compose up -d --build   # http://localhost:3000
```

The port is bound to localhost only. For access from a phone, put the app behind HTTPS (reverse proxy) or a private
network such as Tailscale. Back up the `pgdata` volume, for example with `pg_dump`.

## Deploy to Vercel + Neon

Set the project root to this folder and add `DATABASE_URL` (Neon, EU region). Migrations run automatically on start.
Check that your Vercel plan permits commercial use.

## First steps

1. Nastavení: enter the IČO, load the company from ARES, add the bank account and the register entry.
2. Nastavení → Číselná řada: if invoices were already issued this year elsewhere, enter the last used sequence number.
3. Klienti: add clients by IČO.
4. Faktury: create a draft, check the PDF, then issue it. Issued invoices cannot be edited.
5. Export: send the accountant one test file before relying on the import.

## Tests

```bash
npm test            # unit, service and PDF tests; ISDOC is validated against the official XSD when xmllint is installed
npm run typecheck
```

## Known limits

- VAT payer mode is not implemented (the supplier is a non-payer).
- No credit notes, advance invoices, recurring invoices or e-mail sending yet.
- Payments are marked manually.
- The Pohoda XML follows the official Stormware sample but has not been imported into a live Pohoda instance.
