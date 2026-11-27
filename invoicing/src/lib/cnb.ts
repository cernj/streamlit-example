/** Czech National Bank daily exchange rate (CZK per 1 unit of the currency), as a decimal string. */
export async function fetchCnbRate(currency: string, date: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.cnb.cz/cnbapi/exrates/daily?date=${date}&lang=EN`, {
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { rates?: { currencyCode: string; amount: number; rate: number }[] };
    const r = data.rates?.find((x) => x.currencyCode === currency);
    if (!r || !r.amount || !r.rate) return null;
    return (r.rate / r.amount).toFixed(4);
  } catch {
    return null;
  }
}
