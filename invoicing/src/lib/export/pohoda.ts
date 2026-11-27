import type { InvoiceDoc } from '@/lib/types';
import { parseCzAccount } from '@/lib/bank';
import { milliToDecimal, minorToDecimal } from '@/lib/money';
import { variableSymbol } from '@/lib/numbering';
import { el, esc } from '@/lib/xml';

export type PohodaOptions = {
  /** IČO of the accounting unit the data is imported into. */
  ico: string;
  /** Optional "předkontace" abbreviation agreed with the accountant, e.g. "3Fv". */
  accounting?: string | null;
  vatPayer: boolean;
};

/**
 * Pohoda XML dataPack (schema version 2.0) with issued invoices.
 * Structure follows the official Stormware sample for importing "Faktury vydané".
 * Non-payer invoices use VAT rate "none" and are excluded from the VAT return.
 */
export function buildPohodaXml(docs: InvoiceDoc[], opts: PohodaOptions): string {
  const items = docs.map((d, i) => dataPackItem(d, i, opts)).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<dat:dataPack id="inv-${Date.now()}" ico="${esc(opts.ico)}" application="Invoicing" version="2.0" note="Import faktur vydaných"
  xmlns:dat="http://www.stormware.cz/schema/version_2/data.xsd"
  xmlns:inv="http://www.stormware.cz/schema/version_2/invoice.xsd"
  xmlns:typ="http://www.stormware.cz/schema/version_2/type.xsd">
${items}
</dat:dataPack>
`;
}

function dataPackItem(d: InvoiceDoc, index: number, opts: PohodaOptions): string {
  const { invoice: inv, client, supplier } = d;
  const foreign = inv.currency !== 'CZK';
  const acc = supplier.bankAccount ? parseCzAccount(supplier.bankAccount) : null;
  const text = d.items[0]?.description ?? `Faktura ${inv.number}`;

  const lines = d.items
    .map((it) => {
      const price = `<typ:unitPrice>${minorToDecimal(it.unitPriceMinor)}</typ:unitPrice><typ:price>${minorToDecimal(it.totalMinor)}</typ:price>`;
      return `        <inv:invoiceItem>
          ${el('inv:text', it.description, 90)}
          <inv:quantity>${milliToDecimal(it.quantityMilli)}</inv:quantity>
          ${el('inv:unit', it.unit, 10)}
          <inv:payVAT>false</inv:payVAT>
          <inv:rateVAT>none</inv:rateVAT>
          ${foreign ? `<inv:foreignCurrency>${price}</inv:foreignCurrency>` : `<inv:homeCurrency>${price}</inv:homeCurrency>`}
        </inv:invoiceItem>`;
    })
    .join('\n');

  const summary = foreign
    ? `<inv:foreignCurrency>
          <typ:currency><typ:ids>${esc(inv.currency)}</typ:ids></typ:currency>
          <typ:rate>${esc(inv.exchangeRate)}</typ:rate>
          <typ:amount>1</typ:amount>
          <typ:priceSum>${minorToDecimal(inv.totalMinor)}</typ:priceSum>
        </inv:foreignCurrency>`
    : `<inv:homeCurrency>
          <typ:priceNone>${minorToDecimal(inv.totalMinor)}</typ:priceNone>
        </inv:homeCurrency>`;

  return `  <dat:dataPackItem id="${esc(inv.number ?? String(index + 1))}" version="2.0">
    <inv:invoice version="2.0">
      <inv:invoiceHeader>
        <inv:invoiceType>issuedInvoice</inv:invoiceType>
        <inv:number><typ:numberRequested>${esc(inv.number)}</typ:numberRequested></inv:number>
        <inv:symVar>${esc(variableSymbol(inv.number ?? ''))}</inv:symVar>
        <inv:date>${inv.issueDate}</inv:date>
        <inv:dateTax>${inv.issueDate}</inv:dateTax>
        <inv:dateAccounting>${inv.issueDate}</inv:dateAccounting>
        <inv:dateDue>${inv.dueDate}</inv:dateDue>
        ${opts.accounting ? `<inv:accounting><typ:ids>${esc(opts.accounting)}</typ:ids></inv:accounting>` : ''}
        <inv:classificationVAT><typ:classificationVATType>${opts.vatPayer ? 'inland' : 'nonSubsume'}</typ:classificationVATType></inv:classificationVAT>
        ${el('inv:text', text, 240)}
        <inv:partnerIdentity>
          <typ:address>
            ${el('typ:company', client.name, 255)}
            ${el('typ:city', client.city, 45)}
            ${el('typ:street', client.street, 64)}
            ${el('typ:zip', client.zip, 15)}
            ${el('typ:ico', client.ico, 15)}
            ${el('typ:dic', client.dic, 18)}
            ${client.country && client.country !== 'CZ' ? `<typ:country><typ:ids>${esc(client.country)}</typ:ids></typ:country>` : ''}
            ${el('typ:email', client.email, 98)}
          </typ:address>
        </inv:partnerIdentity>
        ${el('inv:numberOrder', inv.orderNumber, 32)}
        <inv:paymentType><typ:paymentType>draft</typ:paymentType></inv:paymentType>
        ${acc ? `<inv:account><typ:accountNo>${esc(acc.prefix ? `${acc.prefix}-${acc.number}` : acc.number)}</typ:accountNo><typ:bankCode>${esc(acc.bankCode)}</typ:bankCode></inv:account>` : ''}
        ${el('inv:note', inv.note)}
        <inv:intNote>Import z fakturační aplikace.</inv:intNote>
      </inv:invoiceHeader>
      <inv:invoiceDetail>
${lines}
      </inv:invoiceDetail>
      <inv:invoiceSummary>
        <inv:roundingDocument>none</inv:roundingDocument>
        ${summary}
      </inv:invoiceSummary>
    </inv:invoice>
  </dat:dataPackItem>`;
}
