import Link from 'next/link';
import { asc } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { PageTitle } from '@/components/ui';

export default async function ClientsPage() {
  const db = await getDb();
  const clients = await db.select().from(schema.clients).orderBy(asc(schema.clients.archived), asc(schema.clients.name));
  return (
    <>
      <PageTitle title="Klienti"><Link href="/clients/new" className="btn btn-primary">Nový klient</Link></PageTitle>
      {clients.length ? (
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead><tr><th className="th">Název</th><th className="th">IČO</th><th className="th hidden sm:table-cell">Město</th><th className="th hidden sm:table-cell">Jazyk</th></tr></thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className={`border-t border-line ${c.archived ? 'text-muted' : ''}`}>
                  <td className="td"><Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.name}</Link>{c.archived ? ' (archiv)' : ''}</td>
                  <td className="td">{c.ico}</td>
                  <td className="td hidden sm:table-cell">{c.city}</td>
                  <td className="td hidden sm:table-cell">{c.language === 'en' ? 'EN' : 'CZ'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card text-sm text-muted">Zatím žádní klienti. Přidejte prvního zadáním IČO, údaje se načtou z ARES.</div>
      )}
    </>
  );
}
