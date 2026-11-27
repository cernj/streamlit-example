import type { InvoiceDoc } from '@/lib/types';
import { minorToDecimal } from '@/lib/money';

const cell = (v: string | number | null | undefined) => {
  let s = String(v ?? '');
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** Semicolon-separated CSV with a UTF-8 BOM, which opens correctly in Czech Excel. */
export function buildCsv(docs: InvoiceDoc[]): string {
  const header = ['Číslo', 'Stav', 'Datum vystavení', 'Datum splatnosti', 'Datum úhrady', 'Odběratel', 'IČO', 'DIČ', 'Měna', 'Částka', 'Kurz', 'Částka CZK'];
  const rows = docs.map(({ invoice: i, client: c }) =>
    [
      i.number, i.status === 'cancelled' ? 'stornováno' : i.paidDate ? 'uhrazeno' : 'vystaveno',
      i.issueDate, i.dueDate, i.paidDate, c.name, c.ico, c.dic, i.currency,
      minorToDecimal(i.totalMinor).replace('.', ','), i.exchangeRate?.replace('.', ','),
      minorToDecimal(i.totalCzkMinor).replace('.', ','),
    ].map(cell).join(';'),
  );
  return `﻿${[header.map(cell).join(';'), ...rows].join('\r\n')}\r\n`;
}
