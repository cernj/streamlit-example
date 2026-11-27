import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/auth';
import { buildIsdoc } from '@/lib/export/isdoc';
import { loadInvoiceDoc } from '@/lib/service';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthenticated())) return new NextResponse('Unauthorized', { status: 401 });
  const id = Number((await params).id);
  const doc = Number.isInteger(id) ? await loadInvoiceDoc(id) : null;
  if (!doc || doc.invoice.status === 'draft') return new NextResponse('Not found', { status: 404 });
  return new NextResponse(buildIsdoc(doc), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${doc.invoice.number}.isdoc"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
