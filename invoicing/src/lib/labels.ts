import type { Lang } from '@/lib/types';

/** Texts printed on the invoice document. The app UI itself is Czech only. */
export const invoiceLabels = {
  cs: {
    title: 'Faktura', supplier: 'Dodavatel', customer: 'Odběratel', ico: 'IČO', dic: 'DIČ',
    issueDate: 'Datum vystavení', dueDate: 'Datum splatnosti', paymentMethod: 'Forma úhrady',
    bankTransfer: 'Bankovním převodem', variableSymbol: 'Variabilní symbol', account: 'Číslo účtu',
    order: 'Objednávka', description: 'Popis', quantity: 'Množství', unit: 'MJ', unitPrice: 'Cena za MJ',
    amount: 'Celkem', totalDue: 'Celkem k úhradě', payment: 'Platební údaje', qr: 'QR Platba',
    nonPayer: 'Dodavatel není plátcem DPH.', draft: 'KONCEPT', cancelled: 'STORNO', paid: 'Uhrazeno',
    page: 'Strana', rate: 'Kurz',
  },
  en: {
    title: 'Invoice', supplier: 'Supplier', customer: 'Customer', ico: 'Company ID', dic: 'VAT ID',
    issueDate: 'Issue date', dueDate: 'Due date', paymentMethod: 'Payment method',
    bankTransfer: 'Bank transfer', variableSymbol: 'Payment reference', account: 'Account number',
    order: 'Purchase order', description: 'Description', quantity: 'Quantity', unit: 'Unit', unitPrice: 'Unit price',
    amount: 'Amount', totalDue: 'Total due', payment: 'Payment details', qr: 'QR payment',
    nonPayer: 'The supplier is not registered for VAT.', draft: 'DRAFT', cancelled: 'CANCELLED', paid: 'Paid',
    page: 'Page', rate: 'Exchange rate',
  },
} satisfies Record<Lang, Record<string, string>>;

const COUNTRIES: Record<string, { cs: string; en: string }> = {
  CZ: { cs: 'Česká republika', en: 'Czech Republic' }, SK: { cs: 'Slovensko', en: 'Slovakia' },
  DE: { cs: 'Německo', en: 'Germany' }, AT: { cs: 'Rakousko', en: 'Austria' }, PL: { cs: 'Polsko', en: 'Poland' },
  GB: { cs: 'Spojené království', en: 'United Kingdom' }, US: { cs: 'Spojené státy americké', en: 'United States' },
  FR: { cs: 'Francie', en: 'France' }, NL: { cs: 'Nizozemsko', en: 'Netherlands' },
};

export function countryName(code: string, lang: Lang): string {
  return COUNTRIES[code]?.[lang] ?? code;
}
