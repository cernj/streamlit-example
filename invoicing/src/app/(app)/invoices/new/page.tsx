import Link from 'next/link';
import { asc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { InvoiceForm } from '@/components/InvoiceForm';
import { PageTitle } from '@/components/ui';
import { addDays, today } from '@/lib/dates';
import { getSettings } from '@/lib/service';

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const db = await getDb();
  const s = await getSettings();
  const clients = await db.select().from(schema.clients).where(eq(schema.clients.archived, false)).orderBy(asc(schema.clients.name));
  if (!clients.length) {
    return (
      <>
        <PageTitle title="Nová faktura" />
        <div className="card text-sm">Nejprve přidejte klienta. <Link className="underline" href="/clients/new">Nový klient</Link></div>
      </>
    );
  }
  const requestedClient = Number((await searchParams).client);
  const preselected = clients.find((c) => c.id === requestedClient);
  const issueDate = today();
  return (
    <>
      <PageTitle title="Nová faktura" />
      <InvoiceForm
        clients={clients.map((c) => ({ id: c.id, name: c.name, language: c.language, dueDays: c.dueDays, country: c.country }))}
        defaultDueDays={s.defaultDueDays}
        initial={{
          clientId: preselected?.id ?? null, language: preselected?.language ?? 'cs', currency: 'CZK', exchangeRate: '',
          issueDate, dueDate: addDays(issueDate, preselected?.dueDays ?? s.defaultDueDays), orderNumber: '', note: '', items: [],
        }}
      />
    </>
  );
}
