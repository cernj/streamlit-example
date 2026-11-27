import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/auth';
import { renderInvoicePdf } from '@/lib/pdf/InvoicePdf';
import { getSettings, loadInvoiceDoc } from '@/lib/service';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthenticated())) return new NextResponse('Unauthorized', { status: 401 });
  const id = Number((await params).id);
  const doc = Number.isInteger(id) ? await loadInvoiceDoc(id) : null;
  if (!doc) return new NextResponse('Not found', { status: 404 });
  const s = await getSettings();
  const pdf = await renderInvoicePdf(doc, s.accentColor);
  const name = doc.invoice.number ? `faktura-${doc.invoice.number}.pdf` : 'koncept.pdf';
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
