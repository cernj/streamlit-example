import path from 'node:path';
import fs from 'node:fs';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema';

export type Db = PgliteDatabase<typeof schema>;

const g = globalThis as unknown as { __invoicingDb?: Promise<Db> };

async function create(): Promise<Db> {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import('postgres');
    const { drizzle } = await import('drizzle-orm/postgres-js');
    const { migrate } = await import('drizzle-orm/postgres-js/migrator');
    // prepare: false keeps the client compatible with pooled connections (PgBouncer, Neon pooler).
    const client = postgres(url, { max: 5, prepare: false, onnotice: () => {} });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    return db as unknown as Db;
  }
  if (process.env.VERCEL) {
    throw new Error('DATABASE_URL is required on Vercel (the embedded database does not persist there).');
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), 'data', 'pglite');
  if (dir !== 'memory://') fs.mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder });
  return db;
}

/** Lazily opens the database and applies pending migrations once per process. */
export function getDb(): Promise<Db> {
  if (!g.__invoicingDb) {
    g.__invoicingDb = create().catch((e) => {
      g.__invoicingDb = undefined;
      throw e;
    });
  }
  return g.__invoicingDb;
}

export { schema };
