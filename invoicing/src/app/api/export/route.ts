import { NextResponse } from 'next/server';
import { strToU8, zipSync } from 'fflate';
import { isAuthenticated } from '@/lib/auth';
import { buildCsv } from '@/lib/export/csv';
import { buildIsdoc } from '@/lib/export/isdoc';
import { buildPohodaXml } from '@/lib/export/pohoda';
import { renderInvoicePdf } from '@/lib/pdf/InvoicePdf';
import { UserError, getSettings, listDocsForExport } from '@/lib/service';

export const dynamic = 'force-dynamic';

function file(body: BodyInit, type: string, filename: string) {
  return new NextResponse(body, {
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' },
  });
}

export async function GET(req: Request) {
  if (!(await isAuthenticated())) return new NextResponse('Unauthorized', { status: 401 });
  const q = new URL(req.url).searchParams;
  const from = q.get('from') ?? '';
  const to = q.get('to') ?? '';
  const format = q.get('format');
  const s = await getSettings();
  const stamp = `${from}_${to}`;
  try {
    if (format === 'csv') {
      return file(buildCsv(await listDocsForExport(from, to, true)), 'text/csv; charset=utf-8', `faktury_${stamp}.csv`);
    }
    const docs = await listDocsForExport(from, to);
    if (!docs.length) return new NextResponse('V zadaném období nejsou žádné vystavené faktury.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (format === 'pohoda') {
      const xml = buildPohodaXml(docs, { ico: s.ico, accounting: s.pohodaAccounting, vatPayer: s.vatPayer });
      return file(xml, 'application/xml; charset=utf-8', `pohoda_faktury_${stamp}.xml`);
    }
    if (format === 'isdoc') {
      const entries = Object.fromEntries(docs.map((d) => [`${d.invoice.number}.isdoc`, strToU8(buildIsdoc(d))]));
      return file(new Uint8Array(zipSync(entries)), 'application/zip', `isdoc_${stamp}.zip`);
    }
    if (format === 'pdf') {
      const entries: Record<string, Uint8Array> = {};
      for (const d of docs) entries[`faktura-${d.invoice.number}.pdf`] = new Uint8Array(await renderInvoicePdf(d, s.accentColor));
      return file(new Uint8Array(zipSync(entries)), 'application/zip', `faktury_pdf_${stamp}.zip`);
    }
    return new NextResponse('Neznámý formát.', { status: 400 });
  } catch (e) {
    if (e instanceof UserError) return new NextResponse(e.message, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    throw e;
  }
}
