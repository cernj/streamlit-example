import type { Client, Invoice, InvoiceItem, PartySnapshot, Settings } from '@/db/schema';

export type Lang = 'cs' | 'en';

/** An invoice with everything needed to render or export it. */
export type InvoiceDoc = {
  invoice: Invoice;
  items: InvoiceItem[];
  supplier: PartySnapshot;
  client: PartySnapshot;
};

export function supplierFromSettings(s: Settings): PartySnapshot {
  return {
    name: s.companyName, street: s.street, city: s.city, zip: s.zip, country: s.country,
    ico: s.ico || null, dic: s.dic, registerEntry: s.registerEntry, email: s.email, phone: s.phone, web: s.web,
    bankAccount: s.bankAccount, iban: s.iban, swift: s.swift, vatPayer: s.vatPayer,
  };
}

export function partyFromClient(c: Client): PartySnapshot {
  return {
    name: c.name, street: c.street, city: c.city, zip: c.zip, country: c.country,
    ico: c.ico, dic: c.dic, email: c.email,
  };
}
