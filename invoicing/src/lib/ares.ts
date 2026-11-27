/** Lookup of Czech economic subjects in the public ARES registry (Ministry of Finance). */

export type AresCompany = {
  ico: string;
  name: string;
  street: string;
  city: string;
  zip: string;
  country: string;
  dic: string | null;
  registerFile: string | null;
};

export function normalizeIco(input: string): string | null {
  const s = input.replace(/\s/g, '');
  if (!/^\d{1,8}$/.test(s)) return null;
  const ico = s.padStart(8, '0');
  return isValidIco(ico) ? ico : null;
}

/** Checksum of the 8-digit IČO (weights 8..2, modulo 11). */
export function isValidIco(ico: string): boolean {
  if (!/^\d{8}$/.test(ico)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(ico[i]) * (8 - i);
  return (11 - (sum % 11)) % 10 === Number(ico[7]);
}

type AresAddress = {
  kodStatu?: string;
  nazevObce?: string;
  nazevCastiObce?: string;
  nazevUlice?: string;
  cisloDomovni?: number;
  cisloOrientacni?: number;
  cisloOrientacniPismeno?: string;
  psc?: number;
  textovaAdresa?: string;
};

type AresRecord = {
  ico?: string;
  obchodniJmeno?: string;
  dic?: string;
  sidlo?: AresAddress;
  dalsiUdaje?: { spisovaZnacka?: string }[];
};

export function mapAresRecord(r: AresRecord): AresCompany {
  const a = r.sidlo ?? {};
  let houseNo = a.cisloDomovni != null ? String(a.cisloDomovni) : '';
  if (a.cisloOrientacni != null) houseNo += `/${a.cisloOrientacni}${a.cisloOrientacniPismeno ?? ''}`;
  const streetName = a.nazevUlice ?? a.nazevCastiObce ?? a.nazevObce ?? '';
  const street = [streetName, houseNo].filter(Boolean).join(' ') || (a.textovaAdresa ?? '');
  return {
    ico: r.ico ?? '',
    name: r.obchodniJmeno ?? '',
    street,
    city: a.nazevObce ?? '',
    zip: a.psc != null ? String(a.psc).padStart(5, '0') : '',
    country: a.kodStatu ?? 'CZ',
    dic: r.dic ?? null,
    registerFile: r.dalsiUdaje?.find((d) => d.spisovaZnacka)?.spisovaZnacka ?? null,
  };
}

const ARES_URL = 'https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty';

export async function lookupIco(icoInput: string): Promise<AresCompany | null> {
  const ico = normalizeIco(icoInput);
  if (!ico) throw new Error('Neplatné IČO.');
  const res = await fetch(`${ARES_URL}/${ico}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ARES vrátil chybu ${res.status}.`);
  return mapAresRecord((await res.json()) as AresRecord);
}
