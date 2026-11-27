import {
  pgTable, serial, integer, bigint, text, boolean, date, timestamp, jsonb, numeric, uuid, index,
} from 'drizzle-orm/pg-core';

export type PartySnapshot = {
  name: string;
  street: string;
  city: string;
  zip: string;
  country: string; // ISO 3166-1 alpha-2
  ico: string | null;
  dic: string | null;
  registerEntry?: string | null;
  email?: string | null;
  phone?: string | null;
  web?: string | null;
  bankAccount?: string | null; // "prefix-number/bank"
  iban?: string | null;
  swift?: string | null;
  vatPayer?: boolean;
};

/** Single-row table (id = 1): supplier profile and app configuration. */
export const settings = pgTable('settings', {
  id: integer('id').primaryKey().default(1),
  companyName: text('company_name').notNull().default(''),
  street: text('street').notNull().default(''),
  city: text('city').notNull().default(''),
  zip: text('zip').notNull().default(''),
  country: text('country').notNull().default('CZ'),
  ico: text('ico').notNull().default(''),
  dic: text('dic'),
  registerEntry: text('register_entry'),
  vatPayer: boolean('vat_payer').notNull().default(false),
  bankAccount: text('bank_account'),
  iban: text('iban'),
  swift: text('swift'),
  email: text('email'),
  phone: text('phone'),
  web: text('web'),
  defaultDueDays: integer('default_due_days').notNull().default(14),
  numberPrefix: text('number_prefix').notNull().default(''),
  accentColor: text('accent_color').notNull().default('#1f3a5f'),
  pohodaAccounting: text('pohoda_accounting'),
  passwordHash: text('password_hash'),
  sessionSecret: text('session_secret'),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  ico: text('ico'),
  dic: text('dic'),
  street: text('street').notNull().default(''),
  city: text('city').notNull().default(''),
  zip: text('zip').notNull().default(''),
  country: text('country').notNull().default('CZ'),
  email: text('email'),
  language: text('language').notNull().default('cs'),
  dueDays: integer('due_days'),
  note: text('note'),
  archived: boolean('archived').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Gapless counter per calendar year. Only touched inside the issue transaction. */
export const numberSeries = pgTable('number_series', {
  year: integer('year').primaryKey(),
  lastNumber: integer('last_number').notNull(),
});

export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    uuid: uuid('uuid').notNull().defaultRandom(),
    status: text('status').notNull().default('draft'), // draft | issued | cancelled
    number: text('number').unique(),
    clientId: integer('client_id').notNull().references(() => clients.id),
    language: text('language').notNull().default('cs'), // cs | en
    currency: text('currency').notNull().default('CZK'), // CZK | EUR
    exchangeRate: numeric('exchange_rate', { precision: 12, scale: 4 }), // CZK per 1 unit of foreign currency
    issueDate: date('issue_date').notNull(),
    dueDate: date('due_date').notNull(),
    paidDate: date('paid_date'),
    orderNumber: text('order_number'),
    note: text('note'),
    supplierSnapshot: jsonb('supplier_snapshot').$type<PartySnapshot>(),
    clientSnapshot: jsonb('client_snapshot').$type<PartySnapshot>(),
    totalMinor: bigint('total_minor', { mode: 'number' }).notNull().default(0),
    totalCzkMinor: bigint('total_czk_minor', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
  },
  (t) => [index('invoices_issue_date_idx').on(t.issueDate), index('invoices_client_idx').on(t.clientId)],
);

export const invoiceItems = pgTable('invoice_items', {
  id: serial('id').primaryKey(),
  invoiceId: integer('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  description: text('description').notNull(),
  quantityMilli: bigint('quantity_milli', { mode: 'number' }).notNull(), // quantity * 1000
  unit: text('unit').notNull().default(''),
  unitPriceMinor: bigint('unit_price_minor', { mode: 'number' }).notNull(),
  totalMinor: bigint('total_minor', { mode: 'number' }).notNull(),
});

export type Settings = typeof settings.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceItem = typeof invoiceItems.$inferSelect;
