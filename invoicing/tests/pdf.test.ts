import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderInvoicePdf } from '@/lib/pdf/InvoicePdf';
import type { InvoiceDoc } from '@/lib/types';

export function sampleDoc(over: Partial<InvoiceDoc['invoice']> = {}): InvoiceDoc {
  return {
    invoice: {
      id: 1, uuid: '3f2b8c1e-5a4d-4e6f-9a1b-2c3d4e5f6a7b', status: 'issued', number: '20260014', clientId: 1,
      language: 'cs', currency: 'CZK', exchangeRate: null, issueDate: '2026-11-27', dueDate: '2026-12-11', paidDate: null,
      orderNumber: 'OBJ-2026/118', note: 'Děkujeme za spolupráci.', supplierSnapshot: null, clientSnapshot: null,
      totalMinor: 5300000, totalCzkMinor: 5300000, createdAt: new Date(), issuedAt: new Date(), ...over,
    },
    items: [
      { id: 1, invoiceId: 1, position: 1, description: 'Školení Competitive Intelligence a OSINT pro analytický tým (dvoudenní workshop včetně podkladů)', quantityMilli: 2000, unit: 'den', unitPriceMinor: 2500000, totalMinor: 5000000 },
      { id: 2, invoiceId: 1, position: 2, description: 'Navazující konzultace', quantityMilli: 1500, unit: 'hod', unitPriceMinor: 200000, totalMinor: 300000 },
    ],
    supplier: {
      name: 'Information Factor s.r.o.', street: 'Husovo náměstí 14', city: 'Hostivice', zip: '253 01', country: 'CZ',
      ico: '07861664', dic: null, registerEntry: 'Společnost je zapsána v obchodním rejstříku vedeném Městským soudem v Praze, oddíl C, vložka 308899.',
      email: 'info@example.cz', web: 'example.cz', bankAccount: '19-2000145399/0800', vatPayer: false,
    },
    client: { name: 'Vzorový klient, a.s.', street: 'Dlouhá 12/3a', city: 'Praha 1', zip: '110 00', country: 'CZ', ico: '27082440', dic: 'CZ27082440' },
  };
}

describe('invoice PDF', () => {
  it('renders Czech and English documents', async () => {
    const out = process.env.PDF_OUT;
    for (const [name, doc] of [
      ['cs', sampleDoc()],
      ['en', sampleDoc({ language: 'en', currency: 'EUR', exchangeRate: '24.3150' })],
      ['draft', sampleDoc({ status: 'draft', number: null })],
    ] as const) {
      const buf = await renderInvoicePdf(doc);
      expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeGreaterThan(5000);
      if (out) fs.writeFileSync(path.join(out, `invoice-${name}.pdf`), buf);
    }
  });
});
