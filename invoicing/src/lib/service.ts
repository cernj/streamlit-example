import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import type { Invoice, Settings } from '@/db/schema';
import { fetchCnbRate } from '@/lib/cnb';
import { isIsoDate } from '@/lib/dates';
import { lineTotal, toCzkMinor } from '@/lib/money';
import { formatInvoiceNumber } from '@/lib/numbering';
import { partyFromClient, supplierFromSettings, type InvoiceDoc } from '@/lib/types';

const { settings, clients, invoices, invoiceItems, numberSeries } = schema;

export class UserError extends Error {}

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (row) return row;
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  const [created] = await db.select().from(settings).where(eq(settings.id, 1));
  return created;
}

export type DraftInput = {
  clientId: number;
  language: 'cs' | 'en';
  currency: 'CZK' | 'EUR';
  exchangeRate: string | null;
  issueDate: string;
  dueDate: string;
  orderNumber: string | null;
  note: string | null;
  items: { description: string; quantityMilli: number; unit: string; unitPriceMinor: number }[];
};

function validateDraft(input: DraftInput) {
  if (!isIsoDate(input.issueDate) || !isIsoDate(input.dueDate)) throw new UserError('Neplatné datum.');
  if (input.dueDate < input.issueDate) throw new UserError('Datum splatnosti nesmí předcházet datu vystavení.');
  if (input.exchangeRate && !/^\d+(\.\d{1,4})?$/.test(input.exchangeRate)) throw new UserError('Neplatný kurz.');
  for (const it of input.items) {
    if (!it.description.trim()) throw new UserError('Každá položka musí mít popis.');
    if (it.quantityMilli <= 0 || it.unitPriceMinor < 0) throw new UserError('Neplatné množství nebo cena.');
  }
}

/** Creates a draft, or replaces the content of an existing draft. Issued invoices cannot be edited. */
export async function saveDraft(input: DraftInput, id?: number): Promise<number> {
  validateDraft(input);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [client] = await tx.select().from(clients).where(eq(clients.id, input.clientId));
    if (!client) throw new UserError('Klient neexistuje.');
    const rows = input.items.map((it, i) => ({
      position: i + 1,
      description: it.description.trim(),
      quantityMilli: it.quantityMilli,
      unit: it.unit.trim(),
      unitPriceMinor: it.unitPriceMinor,
      totalMinor: lineTotal(it.quantityMilli, it.unitPriceMinor),
    }));
    const totalMinor = rows.reduce((a, r) => a + r.totalMinor, 0);
    const values = {
      clientId: input.clientId, language: input.language, currency: input.currency,
      exchangeRate: input.currency === 'CZK' ? null : input.exchangeRate,
      issueDate: input.issueDate, dueDate: input.dueDate,
      orderNumber: input.orderNumber, note: input.note, totalMinor,
      totalCzkMinor: input.currency === 'CZK' ? totalMinor : input.exchangeRate ? toCzkMinor(totalMinor, input.exchangeRate) : 0,
    };
    let invoiceId = id;
    if (invoiceId) {
      const updated = await tx.update(invoices).set(values)
        .where(and(eq(invoices.id, invoiceId), eq(invoices.status, 'draft'))).returning({ id: invoices.id });
      if (!updated.length) throw new UserError('Vystavenou fakturu nelze upravovat.');
      await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId));
    } else {
      const [created] = await tx.insert(invoices).values(values).returning({ id: invoices.id });
      invoiceId = created.id;
    }
    if (rows.length) await tx.insert(invoiceItems).values(rows.map((r) => ({ ...r, invoiceId: invoiceId! })));
    return invoiceId;
  });
}

/**
 * Issues a draft: assigns the next gapless number of the year, freezes supplier and client data
 * and fixes the CZK value. Everything happens in one transaction, so a failure consumes no number.
 */
export async function issueInvoice(id: number): Promise<Invoice> {
  const db = await getDb();
  const s = await getSettings();
  if (!s.companyName || !s.ico) throw new UserError('Nejprve vyplňte údaje o firmě v Nastavení.');
  const [draft] = await db.select().from(invoices).where(eq(invoices.id, id));
  if (!draft) throw new UserError('Faktura neexistuje.');

  // Network call stays outside the transaction.
  let rate = draft.exchangeRate;
  if (draft.currency !== 'CZK' && !rate) {
    rate = await fetchCnbRate(draft.currency, draft.issueDate);
    if (!rate) throw new UserError('Kurz ČNB se nepodařilo načíst. Zadejte kurz ručně v konceptu.');
  }

  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.id, id)).for('update');
    if (!inv || inv.status !== 'draft') throw new UserError('Fakturu už nelze vystavit.');
    const items = await tx.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id));
    if (!items.length || inv.totalMinor <= 0) throw new UserError('Faktura musí mít alespoň jednu položku s částkou.');
    const [client] = await tx.select().from(clients).where(eq(clients.id, inv.clientId));

    const year = Number(inv.issueDate.slice(0, 4));
    const [series] = await tx.insert(numberSeries).values({ year, lastNumber: 1 })
      .onConflictDoUpdate({ target: numberSeries.year, set: { lastNumber: sql`${numberSeries.lastNumber} + 1` } })
      .returning();

    const [issued] = await tx.update(invoices).set({
      status: 'issued',
      number: formatInvoiceNumber(s.numberPrefix, year, series.lastNumber),
      exchangeRate: inv.currency === 'CZK' ? null : rate,
      totalCzkMinor: inv.currency === 'CZK' ? inv.totalMinor : toCzkMinor(inv.totalMinor, rate!),
      supplierSnapshot: supplierFromSettings(s),
      clientSnapshot: partyFromClient(client),
      issuedAt: new Date(),
    }).where(eq(invoices.id, id)).returning();
    return issued;
  });
}

export async function setPaid(id: number, paidDate: string | null) {
  if (paidDate && !isIsoDate(paidDate)) throw new UserError('Neplatné datum úhrady.');
  const db = await getDb();
  const r = await db.update(invoices).set({ paidDate })
    .where(and(eq(invoices.id, id), eq(invoices.status, 'issued'))).returning({ id: invoices.id });
  if (!r.length) throw new UserError('Úhradu lze evidovat jen u vystavené faktury.');
}

/** Cancelling keeps the number in the series; the invoice stays in the records as cancelled. */
export async function cancelInvoice(id: number) {
  const db = await getDb();
  const r = await db.update(invoices).set({ status: 'cancelled', paidDate: null })
    .where(and(eq(invoices.id, id), eq(invoices.status, 'issued'))).returning({ id: invoices.id });
  if (!r.length) throw new UserError('Stornovat lze jen vystavenou fakturu.');
}

export async function deleteDraft(id: number) {
  const db = await getDb();
  const r = await db.delete(invoices).where(and(eq(invoices.id, id), eq(invoices.status, 'draft'))).returning({ id: invoices.id });
  if (!r.length) throw new UserError('Smazat lze jen koncept.');
}

export async function duplicateInvoice(id: number, issueDate: string, dueDays: number): Promise<number> {
  const doc = await loadInvoiceDoc(id);
  if (!doc) throw new UserError('Faktura neexistuje.');
  const d = new Date(`${issueDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dueDays);
  return saveDraft({
    clientId: doc.invoice.clientId,
    language: doc.invoice.language as 'cs' | 'en',
    currency: doc.invoice.currency as 'CZK' | 'EUR',
    exchangeRate: null, issueDate, dueDate: d.toISOString().slice(0, 10),
    orderNumber: doc.invoice.orderNumber, note: doc.invoice.note,
    items: doc.items.map((i) => ({ description: i.description, quantityMilli: i.quantityMilli, unit: i.unit, unitPriceMinor: i.unitPriceMinor })),
  });
}

export async function loadInvoiceDoc(id: number): Promise<InvoiceDoc | null> {
  const [doc] = await loadDocs([id]);
  return doc ?? null;
}

async function loadDocs(ids: number[]): Promise<InvoiceDoc[]> {
  if (!ids.length) return [];
  const db = await getDb();
  const invs = await db.select().from(invoices).where(inArray(invoices.id, ids)).orderBy(asc(invoices.issueDate), asc(invoices.id));
  const items = await db.select().from(invoiceItems).where(inArray(invoiceItems.invoiceId, ids)).orderBy(asc(invoiceItems.position));
  const cls = await db.select().from(clients).where(inArray(clients.id, [...new Set(invs.map((i) => i.clientId))]));
  const s = await getSettings();
  return invs.map((invoice) => ({
    invoice,
    items: items.filter((it) => it.invoiceId === invoice.id),
    supplier: invoice.supplierSnapshot ?? supplierFromSettings(s),
    client: invoice.clientSnapshot ?? partyFromClient(cls.find((c) => c.id === invoice.clientId)!),
  }));
}

/** Issued (optionally also cancelled) invoices in a date range, for accounting exports. */
export async function listDocsForExport(from: string, to: string, includeCancelled = false): Promise<InvoiceDoc[]> {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new UserError('Neplatné období.');
  const db = await getDb();
  const statuses = includeCancelled ? ['issued', 'cancelled'] : ['issued'];
  const rows = await db.select({ id: invoices.id }).from(invoices)
    .where(and(inArray(invoices.status, statuses), gte(invoices.issueDate, from), lte(invoices.issueDate, to)));
  return loadDocs(rows.map((r) => r.id));
}

export async function listInvoices() {
  const db = await getDb();
  return db.select({ invoice: invoices, clientName: clients.name }).from(invoices)
    .innerJoin(clients, eq(invoices.clientId, clients.id))
    .orderBy(desc(invoices.issueDate), desc(invoices.id));
}
