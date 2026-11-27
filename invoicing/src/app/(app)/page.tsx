import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { MonthlyChart } from '@/components/MonthlyChart';
import { PageTitle } from '@/components/ui';
import { computeAnalytics } from '@/lib/analytics';
import { today } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { getSettings } from '@/lib/service';
import { VAT_THRESHOLD_HARD_MINOR, VAT_THRESHOLD_SOFT_MINOR, VAT_WARNING_RATIO } from '@/lib/vat';

const czk = (minor: number) => formatMoney(minor, 'CZK').replace(/,00/, '');
const whole = (minor: number) => formatMoney(Math.round(minor / 100) * 100, 'CZK').replace(/,00/, '');
const pct = (x: number) => `${Math.round(x * 100)} %`;
const invoicesWord = (n: number) => `${n} ${n === 1 ? 'faktura' : n >= 2 && n <= 4 ? 'faktury' : 'faktur'}`;

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'bad' }) {
  return (
    <div className="card">
      <div className="eyebrow">{label}</div>
      <div className={`mt-1 text-2xl font-semibold tracking-tight ${tone === 'bad' ? 'text-bad' : ''}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const db = await getDb();
  const s = await getSettings();
  const t = today();
  const currentYear = Number(t.slice(0, 4));
  const rows = await db
    .select({
      clientId: schema.invoices.clientId, clientName: schema.clients.name, issueDate: schema.invoices.issueDate,
      dueDate: schema.invoices.dueDate, paidDate: schema.invoices.paidDate, totalCzkMinor: schema.invoices.totalCzkMinor,
    })
    .from(schema.invoices)
    .innerJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
    .where(and(eq(schema.invoices.status, 'issued')));

  const years = [...new Set([currentYear, ...rows.map((r) => Number(r.issueDate.slice(0, 4)))])].sort((a, b) => b - a);
  const requested = Number((await searchParams).year);
  const year = years.includes(requested) ? requested : currentYear;
  const a = computeAnalytics(rows, year, t);

  const delta = a.previousYearTotalMinor > 0 ? a.totalMinor / a.previousYearTotalMinor - 1 : null;
  const vatRatio = a.totalMinor / VAT_THRESHOLD_SOFT_MINOR;
  const vatState = a.totalMinor >= VAT_THRESHOLD_HARD_MINOR ? 'hard' : vatRatio >= 1 ? 'soft' : vatRatio >= VAT_WARNING_RATIO ? 'warn' : 'ok';
  const vatText = {
    ok: `Do limitu zbývá ${czk(VAT_THRESHOLD_SOFT_MINOR - a.totalMinor)}.`,
    warn: `Pozor, do limitu zbývá jen ${czk(Math.max(0, VAT_THRESHOLD_SOFT_MINOR - a.totalMinor))}. Proberte další postup s účetní.`,
    soft: 'Limit 2 mil. Kč je překročen. Plátcovství DPH vzniká od 1. ledna následujícího roku. Kontaktujte účetní.',
    hard: 'Překročen i limit 2 536 500 Kč. Plátcovství DPH vzniká od následujícího dne. Kontaktujte účetní ihned.',
  }[vatState];

  if (!s.companyName) {
    return (
      <div className="card mt-6">
        <h1 className="text-lg font-semibold">Vítejte</h1>
        <p className="mt-1 text-sm text-muted">Nejprve vyplňte údaje o firmě a bankovní účet. Bez nich nelze vystavit fakturu.</p>
        <Link href="/settings" className="btn btn-primary mt-4">Otevřít nastavení</Link>
      </div>
    );
  }

  return (
    <>
      <PageTitle title="Přehled">
        <div className="flex gap-1" role="group" aria-label="Rok">
          {years.map((y) => (
            <Link key={y} href={`/?year=${y}`} aria-current={y === year ? 'true' : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${y === year ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'}`}>
              {y}
            </Link>
          ))}
        </div>
        <Link href="/invoices/new" className="btn btn-primary">Nová faktura</Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={`Fakturováno ${year}`} value={whole(a.totalMinor)}
          hint={delta === null ? invoicesWord(a.invoiceCount) : `${delta >= 0 ? '+' : '−'}${pct(Math.abs(delta))} oproti ${year - 1}`} />
        <Tile label="Neuhrazeno" value={whole(a.unpaidMinor)} hint="všechny vystavené faktury" />
        <Tile label="Po splatnosti" value={whole(a.overdueMinor)} tone={a.overdueMinor > 0 ? 'bad' : undefined}
          hint={a.overdueCount ? invoicesWord(a.overdueCount) : 'nic po splatnosti'} />
        <Tile label="Průměrná doba úhrady" value={a.averageDaysToPay === null ? '—' : `${a.averageDaysToPay} dní`}
          hint={`průměrná faktura ${whole(a.averageInvoiceMinor)}`} />
      </div>

      {!s.vatPayer ? (
        <section className="card mt-3" aria-labelledby="vat-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="vat-h" className="eyebrow">Obrat pro registraci k DPH ({year}, orientačně)</h2>
            <span className="text-sm font-medium">{czk(a.totalMinor)} z {czk(VAT_THRESHOLD_SOFT_MINOR)} ({pct(vatRatio)})</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(vatRatio * 100))}>
            <div className={`h-full rounded-full ${vatState === 'ok' ? 'bg-chart' : vatState === 'warn' ? 'bg-warn' : 'bg-bad'}`} style={{ width: `${Math.min(100, vatRatio * 100)}%` }} />
          </div>
          <p className={`mt-2 text-sm ${vatState === 'ok' ? 'text-muted' : vatState === 'warn' ? 'text-warn' : 'text-bad'}`}>
            {vatState !== 'ok' ? '⚠ ' : ''}{vatText}
          </p>
          <p className="mt-1 text-xs text-muted">Počítáno z data vystavení faktur. Rozhodný obrat pro DPH může být jiný, potvrďte jej s účetní.</p>
        </section>
      ) : null}

      <section className="card mt-3" aria-labelledby="m-h">
        <h2 id="m-h" className="eyebrow mb-2">Fakturace po měsících (Kč)</h2>
        {a.totalMinor > 0 ? <><div className="hidden sm:block"><MonthlyChart values={a.monthly} year={year} /></div><div className="sm:hidden"><MonthlyChart values={a.monthly} year={year} compact /></div></> : <p className="py-8 text-center text-sm text-muted">V roce {year} zatím nejsou žádné vystavené faktury.</p>}
      </section>

      <div className="mt-3 grid gap-3 lg:grid-cols-5">
        <section className="card lg:col-span-3" aria-labelledby="c-h">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="c-h" className="eyebrow">Největší klienti {year}</h2>
            <span className="text-xs text-muted">největší klient {pct(a.top1Share)} · top 3 {pct(a.top3Share)} · HHI {a.hhi}</span>
          </div>
          {a.topClients.length ? (
            <table className="mt-3 w-full">
              <tbody>
                {a.topClients.slice(0, 8).map((c) => (
                  <tr key={c.clientId} className="border-t border-line">
                    <td className="py-2 pr-3 text-sm">
                      <div className="font-medium">{c.name}</div>
                      <div className="mt-1 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-chart" style={{ width: `${c.share * 100}%` }} /></div>
                    </td>
                    <td className="w-16 py-2 text-right text-sm text-muted">{pct(c.share)}</td>
                    <td className="w-32 py-2 text-right text-sm font-medium">{czk(c.totalMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="mt-3 text-sm text-muted">Žádná data.</p>}
          {a.top1Share > 0.5 ? <p className="mt-3 text-xs text-warn">⚠ Více než polovina tržeb pochází od jednoho klienta.</p> : null}
        </section>

        <section className="card lg:col-span-2" aria-labelledby="a-h">
          <h2 id="a-h" className="eyebrow">Pohledávky podle stáří</h2>
          <table className="mt-3 w-full">
            <tbody>
              {a.aging.map((b) => (
                <tr key={b.label} className="border-t border-line">
                  <td className="py-2 text-sm">{b.label}</td>
                  <td className="py-2 text-right text-sm text-muted">{b.count}×</td>
                  <td className="w-32 py-2 text-right text-sm font-medium">{czk(b.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
