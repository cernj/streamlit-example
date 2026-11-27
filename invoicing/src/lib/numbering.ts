/** Invoice number = optional prefix + year + 4-digit sequence, e.g. 20260001. Also used as variable symbol. */
export function formatInvoiceNumber(prefix: string, year: number, sequence: number): string {
  return `${prefix}${year}${String(sequence).padStart(4, '0')}`;
}

/** Variable symbol: digits only, max 10 characters (Czech banking standard). */
export function variableSymbol(invoiceNumber: string): string {
  return invoiceNumber.replace(/\D/g, '').slice(-10);
}
