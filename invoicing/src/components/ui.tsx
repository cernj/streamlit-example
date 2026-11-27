import type { Invoice } from '@/db/schema';

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 mt-2 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export type DisplayStatus = 'draft' | 'issued' | 'overdue' | 'paid' | 'cancelled';

export function displayStatus(inv: Pick<Invoice, 'status' | 'paidDate' | 'dueDate'>, todayIso: string): DisplayStatus {
  if (inv.status === 'draft') return 'draft';
  if (inv.status === 'cancelled') return 'cancelled';
  if (inv.paidDate) return 'paid';
  return inv.dueDate < todayIso ? 'overdue' : 'issued';
}

const STATUS: Record<DisplayStatus, { label: string; cls: string; icon: string }> = {
  draft: { label: 'Koncept', cls: 'text-muted border-line', icon: '○' },
  issued: { label: 'Vystaveno', cls: 'text-ink border-line', icon: '●' },
  overdue: { label: 'Po splatnosti', cls: 'text-bad border-bad/40', icon: '!' },
  paid: { label: 'Uhrazeno', cls: 'text-good border-good/40', icon: '✓' },
  cancelled: { label: 'Storno', cls: 'text-muted border-line line-through', icon: '×' },
};

export function StatusBadge({ status }: { status: DisplayStatus }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${s.cls}`}>
      <span aria-hidden>{s.icon}</span>{s.label}
    </span>
  );
}
