import { notFound, redirect } from 'next/navigation';
import { asc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { InvoiceForm } from '@/components/InvoiceForm';
import { PageTitle } from '@/components/ui';
import { milliToDecimal, minorToDecimal } from '@/lib/money';
import { getSettings, loadInvoiceDoc } from '@/lib/service';

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const doc = await loadInvoiceDoc(id);
  if (!doc) notFound();
  if (doc.invoice.status !== 'draft') redirect(`/invoices/${id}`);
  const db = await getDb();
  const s = await getSettings();
  const clients = (await db.select().from(schema.clients).orderBy(asc(schema.clients.name)))
    .filter((c) => !c.archived || c.id === doc.invoice.clientId);
  const inv = doc.invoice;
  return (
    <>
      <PageTitle title="Úprava konceptu" />
      <InvoiceForm
        clients={clients.map((c) => ({ id: c.id, name: c.name, language: c.language, dueDays: c.dueDays, country: c.country }))}
        defaultDueDays={s.defaultDueDays}
        initial={{
          id: inv.id, clientId: inv.clientId, language: inv.language, currency: inv.currency,
          exchangeRate: inv.exchangeRate?.replace('.', ',') ?? '', issueDate: inv.issueDate, dueDate: inv.dueDate,
          orderNumber: inv.orderNumber ?? '', note: inv.note ?? '',
          items: doc.items.map((it) => ({
            description: it.description, quantity: milliToDecimal(it.quantityMilli).replace('.', ','), unit: it.unit,
            unitPrice: minorToDecimal(it.unitPriceMinor).replace('.', ','),
          })),
        }}
      />
    </>
  );
}
