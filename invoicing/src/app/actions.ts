'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/db';
import type { ActionState } from '@/components/ActionForm';
import { normalizeIco } from '@/lib/ares';
import {
  createSession, destroySession, hashPassword, loginAllowed, recordFailedLogin, requireAuth, verifyPassword,
} from '@/lib/auth';
import { isValidIban, parseCzAccount } from '@/lib/bank';
import { today } from '@/lib/dates';
import { parseMoney, parseQuantity } from '@/lib/money';
import * as svc from '@/lib/service';

const str = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim();
const opt = (fd: FormData, key: string) => str(fd, key) || null;

/** Runs a mutation and converts expected failures into a message for the form. */
async function run(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof svc.UserError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Neplatný vstup.' };
    throw e;
  }
}

// ---------- authentication ----------

export async function setupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await svc.getSettings();
  if (s.passwordHash) redirect('/login');
  // On a public host, SETUP_TOKEN stops a stranger from claiming the app before the owner does.
  const setupToken = process.env.SETUP_TOKEN;
  if (setupToken && String(fd.get('setupToken') ?? '').trim() !== setupToken) return { error: 'Nesprávný instalační kód.' };
  const password = String(fd.get('password') ?? '');
  if (password.length < 10) return { error: 'Heslo musí mít alespoň 10 znaků.' };
  if (password !== String(fd.get('password2') ?? '')) return { error: 'Hesla se neshodují.' };
  const db = await getDb();
  await db.update(schema.settings).set({ passwordHash: hashPassword(password) }).where(eq(schema.settings.id, 1));
  await createSession();
  redirect('/settings');
}

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await svc.getSettings();
  if (!s.passwordHash) redirect('/setup');
  if (!loginAllowed()) return { error: 'Příliš mnoho pokusů. Zkuste to za 15 minut.' };
  if (!verifyPassword(String(fd.get('password') ?? ''), s.passwordHash)) {
    recordFailedLogin();
    return { error: 'Nesprávné heslo.' };
  }
  await createSession();
  redirect('/');
}

export async function logoutAction() {
  await destroySession();
  redirect('/login');
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const s = await svc.getSettings();
  if (!verifyPassword(String(fd.get('current') ?? ''), s.passwordHash!)) return { error: 'Současné heslo nesouhlasí.' };
  const password = String(fd.get('password') ?? '');
  if (password.length < 10) return { error: 'Nové heslo musí mít alespoň 10 znaků.' };
  const db = await getDb();
  await db.update(schema.settings).set({ passwordHash: hashPassword(password) }).where(eq(schema.settings.id, 1));
  return { ok: 'Heslo bylo změněno.' };
}

// ---------- settings ----------

export async function saveSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const ico = normalizeIco(str(fd, 'ico'));
  if (!ico) return { error: 'Neplatné IČO.' };
  if (!str(fd, 'companyName')) return { error: 'Vyplňte název firmy.' };
  const bankAccount = opt(fd, 'bankAccount');
  if (bankAccount && !parseCzAccount(bankAccount)) return { error: 'Číslo účtu zadejte ve tvaru 123456789/0100.' };
  const iban = opt(fd, 'iban')?.replace(/\s/g, '').toUpperCase() ?? null;
  if (iban && !isValidIban(iban)) return { error: 'Neplatný IBAN.' };
  const dueDays = Number(str(fd, 'defaultDueDays'));
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) return { error: 'Neplatná splatnost.' };
  const accent = str(fd, 'accentColor');
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return { error: 'Neplatná barva.' };
  const prefix = str(fd, 'numberPrefix');
  if (!/^[A-Za-z0-9-]{0,6}$/.test(prefix)) return { error: 'Prefix smí obsahovat nejvýše 6 písmen, číslic nebo pomlček.' };

  const db = await getDb();
  await db.update(schema.settings).set({
    companyName: str(fd, 'companyName'), street: str(fd, 'street'), city: str(fd, 'city'), zip: str(fd, 'zip'),
    country: 'CZ', ico, dic: opt(fd, 'dic'), registerEntry: opt(fd, 'registerEntry'),
    vatPayer: false, bankAccount, iban, swift: opt(fd, 'swift'), email: opt(fd, 'email'), phone: opt(fd, 'phone'),
    web: opt(fd, 'web'), defaultDueDays: dueDays, numberPrefix: prefix, accentColor: accent,
    pohodaAccounting: opt(fd, 'pohodaAccounting'),
  }).where(eq(schema.settings.id, 1));
  revalidatePath('/', 'layout');
  return { ok: 'Nastavení uloženo.' };
}

/** Moves the yearly counter forward, e.g. when invoices of this year were issued in another system. */
export async function setSeriesAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const year = Number(today().slice(0, 4));
  const last = Number(str(fd, 'lastNumber'));
  if (!Number.isInteger(last) || last < 0 || last > 9998) return { error: 'Zadejte celé číslo 0 až 9998.' };
  const db = await getDb();
  const [current] = await db.select().from(schema.numberSeries).where(eq(schema.numberSeries.year, year));
  if (current && last < current.lastNumber) return { error: `Řadu lze posunout jen dopředu (aktuálně ${current.lastNumber}).` };
  await db.insert(schema.numberSeries).values({ year, lastNumber: last })
    .onConflictDoUpdate({ target: schema.numberSeries.year, set: { lastNumber: last } });
  revalidatePath('/settings');
  return { ok: `Další faktura v roce ${year} dostane pořadové číslo ${last + 1}.` };
}

// ---------- clients ----------

export async function saveClientAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const id = Number(str(fd, 'id')) || null;
  const name = str(fd, 'name');
  if (!name) return { error: 'Vyplňte název klienta.' };
  const country = (str(fd, 'country') || 'CZ').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return { error: 'Země musí být dvoupísmenný kód (např. CZ).' };
  let ico = opt(fd, 'ico');
  if (ico && country === 'CZ') {
    ico = normalizeIco(ico);
    if (!ico) return { error: 'Neplatné IČO.' };
  }
  const dueRaw = str(fd, 'dueDays');
  const dueDays = dueRaw === '' ? null : Number(dueRaw);
  if (dueDays !== null && (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365)) return { error: 'Neplatná splatnost.' };
  const values = {
    name, ico, dic: opt(fd, 'dic'), street: str(fd, 'street'), city: str(fd, 'city'), zip: str(fd, 'zip'), country,
    email: opt(fd, 'email'), language: str(fd, 'language') === 'en' ? 'en' : 'cs', dueDays, note: opt(fd, 'note'),
    archived: fd.get('archived') === 'on',
  };
  const db = await getDb();
  if (id) await db.update(schema.clients).set(values).where(eq(schema.clients.id, id));
  else await db.insert(schema.clients).values(values);
  revalidatePath('/clients');
  redirect('/clients');
}

// ---------- invoices ----------

const itemSchema = z.array(z.object({
  description: z.string().trim().min(1, 'Každá položka musí mít popis.').max(500),
  quantity: z.string(),
  unit: z.string().max(10),
  unitPrice: z.string(),
})).min(1, 'Přidejte alespoň jednu položku.').max(100);

export async function saveInvoiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  let invoiceId = Number(str(fd, 'id')) || undefined;
  const result = await run(async () => {
    let raw: unknown;
    try { raw = JSON.parse(str(fd, 'items')); } catch { throw new svc.UserError('Neplatné položky.'); }
    const items = itemSchema.parse(raw).map((it) => {
      const quantityMilli = parseQuantity(it.quantity);
      const unitPriceMinor = parseMoney(it.unitPrice);
      if (quantityMilli === null) throw new svc.UserError(`Neplatné množství u položky „${it.description}“.`);
      if (unitPriceMinor === null) throw new svc.UserError(`Neplatná cena u položky „${it.description}“.`);
      return { description: it.description, quantityMilli, unit: it.unit, unitPriceMinor };
    });
    const currency = str(fd, 'currency') === 'EUR' ? 'EUR' : 'CZK';
    const rate = str(fd, 'exchangeRate').replace(',', '.');
    invoiceId = await svc.saveDraft({
      clientId: Number(str(fd, 'clientId')),
      language: str(fd, 'language') === 'en' ? 'en' : 'cs',
      currency, exchangeRate: currency === 'EUR' && rate ? rate : null,
      issueDate: str(fd, 'issueDate'), dueDate: str(fd, 'dueDate'),
      orderNumber: opt(fd, 'orderNumber'), note: opt(fd, 'note'), items,
    }, invoiceId);
  });
  if (result) return result;
  revalidatePath('/', 'layout');
  redirect(`/invoices/${invoiceId}`);
}

const idOf = (fd: FormData) => Number(str(fd, 'id'));

export async function issueInvoiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const r = await run(async () => { await svc.issueInvoice(idOf(fd)); });
  revalidatePath('/', 'layout');
  return r;
}

export async function setPaidAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const r = await run(() => svc.setPaid(idOf(fd), opt(fd, 'paidDate')));
  revalidatePath('/', 'layout');
  return r;
}

export async function cancelInvoiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const r = await run(() => svc.cancelInvoice(idOf(fd)));
  revalidatePath('/', 'layout');
  return r;
}

export async function deleteDraftAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  const r = await run(() => svc.deleteDraft(idOf(fd)));
  if (r) return r;
  revalidatePath('/', 'layout');
  redirect('/invoices');
}

export async function duplicateInvoiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAuth();
  let newId = 0;
  const r = await run(async () => {
    const s = await svc.getSettings();
    newId = await svc.duplicateInvoice(idOf(fd), today(), s.defaultDueDays);
  });
  if (r) return r;
  revalidatePath('/', 'layout');
  redirect(`/invoices/${newId}/edit`);
}

export async function seriesInfo() {
  await requireAuth();
  const db = await getDb();
  const year = Number(today().slice(0, 4));
  const [row] = await db.select({ last: sql<number>`${schema.numberSeries.lastNumber}` }).from(schema.numberSeries)
    .where(eq(schema.numberSeries.year, year));
  return { year, last: row?.last ?? 0 };
}
