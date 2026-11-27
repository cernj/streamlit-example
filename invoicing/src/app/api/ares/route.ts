import { NextResponse } from 'next/server';
import { lookupIco, normalizeIco } from '@/lib/ares';
import { isAuthenticated } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await isAuthenticated())) return NextResponse.json({ error: 'Nepřihlášen.' }, { status: 401 });
  const ico = normalizeIco(new URL(req.url).searchParams.get('ico') ?? '');
  if (!ico) return NextResponse.json({ error: 'Neplatné IČO.' }, { status: 400 });
  try {
    const company = await lookupIco(ico);
    if (!company) return NextResponse.json({ error: 'Subjekt s tímto IČO nebyl v ARES nalezen.' }, { status: 404 });
    return NextResponse.json(company);
  } catch {
    return NextResponse.json({ error: 'ARES je nedostupný. Zkuste to později nebo vyplňte údaje ručně.' }, { status: 502 });
  }
}
