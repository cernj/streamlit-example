/** Czech bank account helpers and the QR Platba (SPAYD) payload. */

export type CzAccount = { prefix: string; number: string; bankCode: string };

/** Parses "19-2000145399/0800" or "2000145399/0800". */
export function parseCzAccount(input: string): CzAccount | null {
  const m = /^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/.exec(input.replace(/\s/g, ''));
  if (!m) return null;
  return { prefix: m[1] ?? '', number: m[2], bankCode: m[3] };
}

function mod97(numeric: string): number {
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + (ch.charCodeAt(0) - 48)) % 97;
  return rem;
}

export function czAccountToIban(acc: CzAccount): string {
  const bban = acc.bankCode + acc.prefix.padStart(6, '0') + acc.number.padStart(10, '0');
  const check = 98 - mod97(`${bban}123500`); // C=12, Z=35, "00"
  return `CZ${String(check).padStart(2, '0')}${bban}`;
}

export function isValidIban(iban: string): boolean {
  const s = iban.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const rearranged = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  return mod97(rearranged) === 1;
}

/** Resolves the IBAN to pay to: explicit IBAN wins, otherwise derived from the Czech account number. */
export function resolveIban(iban?: string | null, bankAccount?: string | null): string | null {
  if (iban && isValidIban(iban)) return iban.replace(/\s/g, '').toUpperCase();
  const acc = bankAccount ? parseCzAccount(bankAccount) : null;
  return acc ? czAccountToIban(acc) : null;
}

const spaydText = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\*/g, ' ').toUpperCase().slice(0, 60);

/** Short Payment Descriptor 1.0 used by Czech banking apps ("QR Platba"). */
export function buildSpayd(p: {
  iban: string;
  amountMinor: number;
  currency: string;
  variableSymbol?: string;
  message?: string;
  dueDate?: string; // YYYY-MM-DD
}): string {
  const parts = ['SPD', '1.0', `ACC:${p.iban}`, `AM:${(p.amountMinor / 100).toFixed(2)}`, `CC:${p.currency}`];
  if (p.variableSymbol) parts.push(`X-VS:${p.variableSymbol}`);
  if (p.dueDate) parts.push(`DT:${p.dueDate.replace(/-/g, '')}`);
  if (p.message) parts.push(`MSG:${spaydText(p.message)}`);
  return parts.join('*');
}
