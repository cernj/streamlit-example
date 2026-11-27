import { daysBetween } from '@/lib/dates';

export type AnalyticsInvoice = {
  clientId: number;
  clientName: string;
  issueDate: string;
  dueDate: string;
  paidDate: string | null;
  totalCzkMinor: number;
};

export type Analytics = {
  year: number;
  totalMinor: number;
  previousYearTotalMinor: number;
  invoiceCount: number;
  averageInvoiceMinor: number;
  monthly: number[]; // 12 values, CZK minor units
  topClients: { clientId: number; name: string; totalMinor: number; share: number; count: number }[];
  top1Share: number;
  top3Share: number;
  /** Herfindahl-Hirschman index of client revenue shares, 0..10000. */
  hhi: number;
  unpaidMinor: number;
  overdueMinor: number;
  overdueCount: number;
  aging: { label: string; totalMinor: number; count: number }[];
  averageDaysToPay: number | null;
};

/** Pure aggregation over issued, non-cancelled invoices. All amounts in CZK minor units. */
export function computeAnalytics(all: AnalyticsInvoice[], year: number, todayIso: string): Analytics {
  const inYear = all.filter((i) => i.issueDate.startsWith(`${year}-`));
  const prev = all.filter((i) => i.issueDate.startsWith(`${year - 1}-`));
  const sum = (xs: AnalyticsInvoice[]) => xs.reduce((a, i) => a + i.totalCzkMinor, 0);
  const totalMinor = sum(inYear);

  const monthly = Array<number>(12).fill(0);
  for (const i of inYear) monthly[Number(i.issueDate.slice(5, 7)) - 1] += i.totalCzkMinor;

  const byClient = new Map<number, { clientId: number; name: string; totalMinor: number; count: number }>();
  for (const i of inYear) {
    const c = byClient.get(i.clientId) ?? { clientId: i.clientId, name: i.clientName, totalMinor: 0, count: 0 };
    c.totalMinor += i.totalCzkMinor;
    c.count += 1;
    byClient.set(i.clientId, c);
  }
  const topClients = [...byClient.values()]
    .sort((a, b) => b.totalMinor - a.totalMinor)
    .map((c) => ({ ...c, share: totalMinor > 0 ? c.totalMinor / totalMinor : 0 }));
  const shareOfTop = (n: number) => topClients.slice(0, n).reduce((a, c) => a + c.share, 0);
  const hhi = Math.round(topClients.reduce((a, c) => a + (c.share * 100) ** 2, 0));

  // Receivables are evaluated across all years, not only the selected one.
  const unpaid = all.filter((i) => !i.paidDate);
  const overdue = unpaid.filter((i) => i.dueDate < todayIso);
  const buckets = [
    { label: 'Před splatností', min: -Infinity, max: 0 },
    { label: '1–30 dní', min: 1, max: 30 },
    { label: '31–60 dní', min: 31, max: 60 },
    { label: '61–90 dní', min: 61, max: 90 },
    { label: 'Více než 90 dní', min: 91, max: Infinity },
  ];
  const aging = buckets.map((b) => {
    const xs = unpaid.filter((i) => {
      const late = daysBetween(i.dueDate, todayIso);
      return late >= b.min && late <= b.max;
    });
    return { label: b.label, totalMinor: sum(xs), count: xs.length };
  });

  const paid = inYear.filter((i) => i.paidDate);
  const averageDaysToPay = paid.length
    ? Math.round(paid.reduce((a, i) => a + daysBetween(i.issueDate, i.paidDate!), 0) / paid.length)
    : null;

  return {
    year, totalMinor, previousYearTotalMinor: sum(prev), invoiceCount: inYear.length,
    averageInvoiceMinor: inYear.length ? Math.round(totalMinor / inYear.length) : 0,
    monthly, topClients, top1Share: shareOfTop(1), top3Share: shareOfTop(3), hhi,
    unpaidMinor: sum(unpaid), overdueMinor: sum(overdue), overdueCount: overdue.length, aging, averageDaysToPay,
  };
}
