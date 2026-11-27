import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { lineTotal, minorToDecimal, parseMoney, parseQuantity, toCzkMinor, formatMoney, milliToDecimal } from '@/lib/money';
import { buildSpayd, czAccountToIban, isValidIban, parseCzAccount, resolveIban } from '@/lib/bank';
import { isValidIco, mapAresRecord, normalizeIco } from '@/lib/ares';
import { formatInvoiceNumber, variableSymbol } from '@/lib/numbering';
import { computeAnalytics } from '@/lib/analytics';
import { addDays, daysBetween, formatDate, isIsoDate } from '@/lib/dates';
import { splitStreet } from '@/lib/export/isdoc';

describe('money', () => {
  it('parses Czech and English notation into minor units', () => {
    expect(parseMoney('1 500,50')).toBe(150050);
    expect(parseMoney('1500.5')).toBe(150050);
    expect(parseMoney('0')).toBe(0);
    expect(parseMoney('12,345')).toBeNull();
    expect(parseMoney('-5')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
  });
  it('parses quantities to thousandths', () => {
    expect(parseQuantity('1,5')).toBe(1500);
    expect(parseQuantity('0')).toBeNull();
  });
  it('rounds line totals half up without float drift', () => {
    expect(lineTotal(1500, 100000)).toBe(150000);
    expect(lineTotal(333, 1000)).toBe(333);
    expect(lineTotal(1, 500)).toBe(1); // 0.001 * 5.00 = 0.005 -> 0.01
    expect(lineTotal(3000, 33333)).toBe(99999);
  });
  it('converts foreign currency with a 4-decimal rate', () => {
    expect(toCzkMinor(100000, '25.1250')).toBe(2512500);
    expect(toCzkMinor(1, '24.3')).toBe(24);
  });
  it('formats', () => {
    expect(minorToDecimal(150050)).toBe('1500.50');
    expect(milliToDecimal(1500)).toBe('1.5');
    expect(formatMoney(1250000, 'CZK', 'cs')).toBe('12 500,00 Kč');
    expect(formatMoney(1250000, 'EUR', 'en')).toBe('€12,500.00');
  });
});

describe('bank', () => {
  it('derives the IBAN from a Czech account number', () => {
    const acc = parseCzAccount('19-2000145399/0800')!;
    expect(czAccountToIban(acc)).toBe('CZ6508000000192000145399');
    expect(isValidIban('CZ65 0800 0000 1920 0014 5399')).toBe(true);
    expect(isValidIban('CZ6608000000192000145399')).toBe(false);
    expect(resolveIban(null, '2000145399/0800')).toBe(czAccountToIban(parseCzAccount('2000145399/0800')!));
  });
  it('builds a SPAYD payload', () => {
    expect(buildSpayd({ iban: 'CZ6508000000192000145399', amountMinor: 1250050, currency: 'CZK', variableSymbol: '20260001', dueDate: '2026-12-11', message: 'Faktura č. 20260001' }))
      .toBe('SPD*1.0*ACC:CZ6508000000192000145399*AM:12500.50*CC:CZK*X-VS:20260001*DT:20261211*MSG:FAKTURA C. 20260001');
  });
});

describe('ARES', () => {
  it('validates the IČO checksum', () => {
    expect(isValidIco('07861664')).toBe(true);
    expect(isValidIco('07861665')).toBe(false);
    expect(normalizeIco('7861664')).toBe('07861664');
    expect(normalizeIco('12x')).toBeNull();
  });
  it('maps a recorded ARES response', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/ares-07861664.json'), 'utf8'));
    expect(mapAresRecord(raw)).toEqual({
      ico: '07861664', name: 'Information Factor s.r.o.', street: 'Husovo náměstí 14', city: 'Hostivice',
      zip: '25301', country: 'CZ', dic: null, registerFile: 'C 308899/MSPH',
    });
  });
  it('builds a street with orientation number and without a street name', () => {
    expect(mapAresRecord({ sidlo: { nazevUlice: 'Dlouhá', cisloDomovni: 12, cisloOrientacni: 3, cisloOrientacniPismeno: 'a', nazevObce: 'Praha', psc: 11000 } }).street).toBe('Dlouhá 12/3a');
    expect(mapAresRecord({ sidlo: { nazevCastiObce: 'Lhota', cisloDomovni: 7, nazevObce: 'Lhota', psc: 1234 } })).toMatchObject({ street: 'Lhota 7', zip: '01234' });
  });
});

describe('numbering and dates', () => {
  it('formats numbers and variable symbols', () => {
    expect(formatInvoiceNumber('', 2026, 1)).toBe('20260001');
    expect(formatInvoiceNumber('FV', 2026, 42)).toBe('FV20260042');
    expect(variableSymbol('FV20260042')).toBe('20260042');
  });
  it('handles dates', () => {
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(formatDate('2026-11-05', 'cs')).toBe('5. 11. 2026');
    expect(formatDate('2026-11-05', 'en')).toBe('5 Nov 2026');
  });
  it('splits street and building number', () => {
    expect(splitStreet('Husovo náměstí 14')).toEqual({ name: 'Husovo náměstí', number: '14' });
    expect(splitStreet('Dlouhá 12/3a')).toEqual({ name: 'Dlouhá', number: '12/3a' });
    expect(splitStreet('Náves')).toEqual({ name: 'Náves', number: '' });
  });
});

describe('analytics', () => {
  const inv = (clientId: number, issueDate: string, total: number, paidDate: string | null = null, dueDate = addDays(issueDate, 14)) =>
    ({ clientId, clientName: `C${clientId}`, issueDate, dueDate, paidDate, totalCzkMinor: total });
  const data = [
    inv(1, '2026-01-10', 600_00, '2026-01-20'),
    inv(2, '2026-01-15', 300_00, '2026-02-04'),
    inv(3, '2026-03-01', 100_00),
    inv(1, '2025-06-01', 500_00, '2025-06-10'),
    inv(2, '2026-11-20', 50_00),
  ];
  const a = computeAnalytics(data, 2026, '2026-11-27');
  it('aggregates revenue', () => {
    expect(a.totalMinor).toBe(1050_00);
    expect(a.previousYearTotalMinor).toBe(500_00);
    expect(a.monthly[0]).toBe(900_00);
    expect(a.monthly[10]).toBe(50_00);
    expect(a.invoiceCount).toBe(4);
  });
  it('ranks clients and measures concentration', () => {
    expect(a.topClients.map((c) => c.clientId)).toEqual([1, 2, 3]);
    expect(a.top1Share).toBeCloseTo(600 / 1050);
    expect(a.top3Share).toBeCloseTo(1);
    expect(a.hhi).toBe(Math.round((600 / 10.5) ** 2 + (350 / 10.5) ** 2 + (100 / 10.5) ** 2));
  });
  it('tracks receivables', () => {
    expect(a.unpaidMinor).toBe(150_00);
    expect(a.overdueMinor).toBe(100_00);
    expect(a.overdueCount).toBe(1);
    expect(a.aging.find((b) => b.label === 'Více než 90 dní')).toMatchObject({ totalMinor: 100_00, count: 1 });
    expect(a.aging[0]).toMatchObject({ totalMinor: 50_00, count: 1 });
    expect(a.averageDaysToPay).toBe(15);
  });
});
