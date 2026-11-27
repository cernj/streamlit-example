/** All amounts are integers in minor units (haléře, cents). Never use floats for money. */

/** Parses "1 500,50" / "1500.5" / "1500" into minor units. Returns null when invalid. */
export function parseMoney(input: string): number | null {
  const s = input.replace(/[\s  ]/g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Parses a quantity with up to 3 decimals into thousandths. Returns null when invalid. */
export function parseQuantity(input: string): number | null {
  const s = input.replace(/[\s  ]/g, '').replace(',', '.');
  const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const milli = Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0'));
  return Number.isSafeInteger(milli) && milli > 0 ? milli : null;
}

/** Line total = quantity * unit price, rounded half up to minor units. */
export function lineTotal(quantityMilli: number, unitPriceMinor: number): number {
  const product = BigInt(quantityMilli) * BigInt(unitPriceMinor);
  return Number((product + 500n) / 1000n);
}

/** Converts a foreign amount to CZK minor units using a rate given as a decimal string (CZK per unit). */
export function toCzkMinor(amountMinor: number, rate: string): number {
  const m = /^(\d+)(?:\.(\d{1,4}))?$/.exec(rate);
  if (!m) throw new Error(`Invalid exchange rate: ${rate}`);
  const rateE4 = BigInt(m[1]) * 10000n + BigInt((m[2] ?? '').padEnd(4, '0'));
  return Number((BigInt(amountMinor) * rateE4 + 5000n) / 10000n);
}

/** "1234.50" style decimal string for XML and CSV. */
export function minorToDecimal(minor: number): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

export function milliToDecimal(milli: number): string {
  const whole = Math.floor(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

const plainSpaces = (s: string) => s.replace(/[  ]/g, ' ');

export function formatMoney(minor: number, currency: string, lang: 'cs' | 'en' = 'cs'): string {
  const locale = lang === 'cs' ? 'cs-CZ' : 'en-GB';
  return plainSpaces(
    new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2 }).format(minor / 100),
  );
}

export function formatQuantity(milli: number, lang: 'cs' | 'en' = 'cs'): string {
  const locale = lang === 'cs' ? 'cs-CZ' : 'en-GB';
  return plainSpaces(new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(milli / 1000));
}
