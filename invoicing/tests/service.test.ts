import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

import { getDb, schema } from '@/db';
import { eq } from 'drizzle-orm';
import * as svc from '@/lib/service';
import { buildIsdoc } from '@/lib/export/isdoc';
import { buildPohodaXml } from '@/lib/export/pohoda';
import { buildCsv } from '@/lib/export/csv';

const hasXmllint = spawnSync('xmllint', ['--version']).status === 0;
const xsd = path.join(__dirname, 'fixtures/isdoc-invoice-6.0.2.xsd');

function xmllint(xml: string, args: string[]) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'inv-')), 'doc.xml');
  fs.writeFileSync(file, xml);
  execFileSync('xmllint', ['--noout', ...args, file], { stdio: 'pipe' });
}

let clientId: number;
const draft = (over: Partial<svc.DraftInput> = {}): svc.DraftInput => ({
  clientId, language: 'cs', currency: 'CZK', exchangeRate: null,
  issueDate: '2026-11-27', dueDate: '2026-12-11', orderNumber: 'OBJ-1', note: 'Děkujeme & <těšíme se>',
  items: [
    { description: 'Školení OSINT', quantityMilli: 2000, unit: 'den', unitPriceMinor: 2500000 },
    { description: 'Konzultace', quantityMilli: 1500, unit: 'hod', unitPriceMinor: 200000 },
  ],
  ...over,
});

beforeAll(async () => {
  const db = await getDb();
  await svc.getSettings();
  await db.update(schema.settings).set({
    companyName: 'Information Factor s.r.o.', street: 'Husovo náměstí 14', city: 'Hostivice', zip: '25301',
    ico: '07861664', registerEntry: 'C 308899 vedená u Městského soudu v Praze', bankAccount: '19-2000145399/0800',
    email: 'info@example.cz',
  }).where(eq(schema.settings.id, 1));
  const [c] = await db.insert(schema.clients).values({
    name: 'Klient & syn, a.s.', ico: '27082440', dic: 'CZ27082440', street: 'Dlouhá 12/3a', city: 'Praha', zip: '11000',
  }).returning();
  clientId = c.id;
});

describe('invoice lifecycle', () => {
  it('computes totals and issues gapless numbers', async () => {
    const a = await svc.saveDraft(draft());
    const b = await svc.saveDraft(draft());
    const docA = (await svc.loadInvoiceDoc(a))!;
    expect(docA.invoice.totalMinor).toBe(5300000);
    expect(docA.invoice.number).toBeNull();

    const ia = await svc.issueInvoice(a);
    const ib = await svc.issueInvoice(b);
    expect(ia.number).toBe('20260001');
    expect(ib.number).toBe('20260002');
    expect(ia.supplierSnapshot?.name).toBe('Information Factor s.r.o.');
    expect(ia.totalCzkMinor).toBe(5300000);
  });

  it('does not consume a number when issuing fails', async () => {
    const empty = await svc.saveDraft(draft({ items: [] }));
    await expect(svc.issueInvoice(empty)).rejects.toThrow(svc.UserError);
    const ok = await svc.issueInvoice(await svc.saveDraft(draft()));
    expect(ok.number).toBe('20260003');
  });

  it('keeps issued invoices immutable and snapshots client data', async () => {
    const id = await svc.saveDraft(draft());
    await svc.issueInvoice(id);
    await expect(svc.saveDraft(draft({ note: 'x' }), id)).rejects.toThrow(/nelze upravovat/);
    await expect(svc.issueInvoice(id)).rejects.toThrow(svc.UserError);
    await expect(svc.deleteDraft(id)).rejects.toThrow(svc.UserError);
    const db = await getDb();
    await db.update(schema.clients).set({ name: 'Přejmenovaný klient' }).where(eq(schema.clients.id, clientId));
    expect((await svc.loadInvoiceDoc(id))!.client.name).toBe('Klient & syn, a.s.');
    await db.update(schema.clients).set({ name: 'Klient & syn, a.s.' }).where(eq(schema.clients.id, clientId));
  });

  it('starts a new series each year', async () => {
    const id = await svc.saveDraft(draft({ issueDate: '2027-01-05', dueDate: '2027-01-19' }));
    expect((await svc.issueInvoice(id)).number).toBe('20270001');
  });

  it('records payment and cancellation', async () => {
    const id = await svc.saveDraft(draft());
    await expect(svc.setPaid(id, '2026-12-01')).rejects.toThrow(svc.UserError);
    await svc.issueInvoice(id);
    await svc.setPaid(id, '2026-12-01');
    expect((await svc.loadInvoiceDoc(id))!.invoice.paidDate).toBe('2026-12-01');
    await svc.cancelInvoice(id);
    expect((await svc.loadInvoiceDoc(id))!.invoice.status).toBe('cancelled');
    const exported = await svc.listDocsForExport('2026-01-01', '2026-12-31');
    expect(exported.some((d) => d.invoice.id === id)).toBe(false);
  });

  it('rejects invalid drafts', async () => {
    await expect(svc.saveDraft(draft({ dueDate: '2026-11-01' }))).rejects.toThrow(/splatnosti/);
    await expect(svc.saveDraft(draft({ clientId: 9999 }))).rejects.toThrow(/Klient/);
  });
});

describe('exports', () => {
  it('ISDOC validates against the official 6.0.2 schema (CZK and EUR)', async () => {
    const czk = (await svc.loadInvoiceDoc((await svc.issueInvoice(await svc.saveDraft(draft()))).id))!;
    const eur = (await svc.loadInvoiceDoc((await svc.issueInvoice(await svc.saveDraft(draft({ currency: 'EUR', exchangeRate: '24.3150', language: 'en' })))).id))!;
    expect(eur.invoice.totalCzkMinor).toBe(Math.round(5300000 * 24.315));
    for (const doc of [czk, eur]) {
      const xml = buildIsdoc(doc);
      expect(xml).toContain('Klient &amp; syn, a.s.');
      if (hasXmllint) xmllint(xml, ['--schema', xsd]);
    }
    expect(buildIsdoc(eur)).toContain('<ForeignCurrencyCode>EUR</ForeignCurrencyCode>');
  });

  it('Pohoda XML is well formed and carries the invoice data', async () => {
    const docs = await svc.listDocsForExport('2026-01-01', '2026-12-31');
    const xml = buildPohodaXml(docs, { ico: '07861664', accounting: null, vatPayer: false });
    if (hasXmllint) xmllint(xml, []);
    expect(xml).toContain('<inv:invoiceType>issuedInvoice</inv:invoiceType>');
    expect(xml).toContain('<typ:numberRequested>20260001</typ:numberRequested>');
    expect(xml).toContain('<typ:priceNone>53000.00</typ:priceNone>');
    expect(xml).toContain('<typ:accountNo>19-2000145399</typ:accountNo><typ:bankCode>0800</typ:bankCode>');
    expect(xml).toContain('<typ:ids>EUR</typ:ids>');
    expect(xml).toContain('Děkujeme &amp; &lt;těšíme se&gt;');
  });

  it('CSV lists invoices including cancelled ones', async () => {
    const csv = buildCsv(await svc.listDocsForExport('2026-01-01', '2026-12-31', true));
    expect(csv.startsWith('﻿"Číslo"')).toBe(true);
    expect(csv).toContain('"stornováno"');
    expect(csv).toContain('"53000,00"');
  });
});
