import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { ClientForm } from '@/components/ClientForm';
import { PageTitle } from '@/components/ui';

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [client] = await db.select().from(schema.clients).where(eq(schema.clients.id, id));
  if (!client) notFound();
  return (
    <>
      <PageTitle title={client.name} />
      <ClientForm client={client} />
      <p className="mt-3 max-w-2xl text-xs text-muted">Změna údajů se projeví jen u nových faktur. Vystavené faktury si uchovávají údaje platné v den vystavení.</p>
    </>
  );
}
