import Link from 'next/link';
import { PageTitle, StatusBadge, displayStatus, type DisplayStatus } from '@/components/ui';
import { formatDate, today } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { listInvoices } from '@/lib/service';

const FILTERS: { key: string; label: string; match: (s: DisplayStatus) => boolean }[] = [
  { key: 'all', label: 'Vše', match: () => true },
  { key: 'draft', label: 'Koncepty', match: (s) => s === 'draft' },
  { key: 'unpaid', label: 'Neuhrazené', match: (s) => s === 'issued' || s === 'overdue' },
  { key: 'overdue', label: 'Po splatnosti', match: (s) => s === 'overdue' },
  { key: 'paid', label: 'Uhrazené', match: (s) => s === 'paid' },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const t = today();
  const requested = (await searchParams).filter;
  const filter = FILTERS.find((f) => f.key === requested) ?? FILTERS[0];
  const all = (await listInvoices()).map((r) => ({ ...r, display: displayStatus(r.invoice, t) }));
  const rows = all.filter((r) => filter.match(r.display));
  return (
    <>
      <PageTitle title="Faktury"><Link href="/invoices/new" className="btn btn-primary">Nová faktura</Link></PageTitle>
      <div className="mb-3 flex gap-1 overflow-x-auto" role="group" aria-label="Filtr">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key === 'all' ? '/invoices' : `/invoices?filter=${f.key}`} aria-current={f === filter ? 'true' : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${f === filter ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'}`}>
            {f.label} <span className="opacity-70">{all.filter((r) => f.match(r.display)).length}</span>
          </Link>
        ))}
      </div>
      {rows.length ? (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Číslo</th><th className="th">Odběratel</th>
                <th className="th hidden md:table-cell">Vystaveno</th><th className="th hidden md:table-cell">Splatnost</th>
                <th className="th text-right">Částka</th><th className="th">Stav</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ invoice: i, clientName, display }) => (
                <tr key={i.id} className="border-t border-line">
                  <td className="td"><Link href={`/invoices/${i.id}`} className="font-medium hover:underline">{i.number ?? 'koncept'}</Link></td>
                  <td className="td">{i.clientSnapshot?.name ?? clientName}</td>
                  <td className="td hidden md:table-cell">{formatDate(i.issueDate)}</td>
                  <td className="td hidden md:table-cell">{formatDate(i.dueDate)}</td>
                  <td className="td whitespace-nowrap text-right font-medium">{formatMoney(i.totalMinor, i.currency)}</td>
                  <td className="td"><StatusBadge status={display} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card text-sm text-muted">Žádné faktury v tomto výběru.</div>
      )}
    </>
  );
}
