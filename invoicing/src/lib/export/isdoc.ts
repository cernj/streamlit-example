import type { PartySnapshot } from '@/db/schema';
import type { InvoiceDoc } from '@/lib/types';
import { parseCzAccount, resolveIban } from '@/lib/bank';
import { milliToDecimal, minorToDecimal, toCzkMinor } from '@/lib/money';
import { variableSymbol } from '@/lib/numbering';
import { el, esc } from '@/lib/xml';

const COUNTRY_NAMES: Record<string, string> = {
  CZ: 'Česká republika', SK: 'Slovensko', DE: 'Německo', AT: 'Rakousko', PL: 'Polsko',
  GB: 'Spojené království', US: 'Spojené státy americké', FR: 'Francie', NL: 'Nizozemsko',
};

/** Splits "Husovo náměstí 14" into street name and building number. */
export function splitStreet(street: string): { name: string; number: string } {
  const m = /^(.*?)\s+(\d[\w/-]*)$/.exec(street.trim());
  return m ? { name: m[1], number: m[2] } : { name: street.trim(), number: '' };
}

function party(p: PartySnapshot): string {
  const s = splitStreet(p.street);
  return `<Party>
      <PartyIdentification><ID>${esc(p.ico)}</ID></PartyIdentification>
      <PartyName><Name>${esc(p.name)}</Name></PartyName>
      <PostalAddress>
        <StreetName>${esc(s.name)}</StreetName>
        <BuildingNumber>${esc(s.number)}</BuildingNumber>
        <CityName>${esc(p.city)}</CityName>
        <PostalZone>${esc(p.zip)}</PostalZone>
        <Country><IdentificationCode>${esc(p.country)}</IdentificationCode><Name>${esc(COUNTRY_NAMES[p.country] ?? p.country)}</Name></Country>
      </PostalAddress>
      ${p.dic ? `<PartyTaxScheme><CompanyID>${esc(p.dic)}</CompanyID><TaxScheme>VAT</TaxScheme></PartyTaxScheme>` : ''}
      ${p.registerEntry ? `<RegisterIdentification><Preformatted>${esc(p.registerEntry)}</Preformatted></RegisterIdentification>` : ''}
      ${p.email || p.phone ? `<Contact>${el('Telephone', p.phone)}${el('ElectronicMail', p.email)}</Contact>` : ''}
    </Party>`;
}

/**
 * ISDOC 6.0.2 invoice (Czech national e-invoice standard), validated against the official XSD in tests.
 * Amounts without the "Curr" suffix are in CZK; "Curr" amounts carry the foreign currency.
 * The supplier is treated as a non-payer of VAT: VATApplicable is false and all tax amounts are zero.
 */
export function buildIsdoc(d: InvoiceDoc): string {
  const { invoice: inv, supplier, client } = d;
  const foreign = inv.currency !== 'CZK';
  const rate = foreign ? (inv.exchangeRate ?? '1') : '1';
  const local = (minor: number) => minorToDecimal(foreign ? toCzkMinor(minor, rate) : minor);
  const curr = (name: string, minor: number) => (foreign ? `<${name}Curr>${minorToDecimal(minor)}</${name}Curr>` : '');
  const totalLocal = minorToDecimal(inv.totalCzkMinor);
  const acc = supplier.bankAccount ? parseCzAccount(supplier.bankAccount) : null;
  const iban = resolveIban(supplier.iban, supplier.bankAccount);

  const lines = d.items
    .map(
      (it, i) => `    <InvoiceLine>
      <ID>${i + 1}</ID>
      <InvoicedQuantity${it.unit ? ` unitCode="${esc(it.unit)}"` : ''}>${milliToDecimal(it.quantityMilli)}</InvoicedQuantity>
      ${curr('LineExtensionAmount', it.totalMinor)}
      <LineExtensionAmount>${local(it.totalMinor)}</LineExtensionAmount>
      ${curr('LineExtensionAmountTaxInclusive', it.totalMinor)}
      <LineExtensionAmountTaxInclusive>${local(it.totalMinor)}</LineExtensionAmountTaxInclusive>
      <LineExtensionTaxAmount>0.00</LineExtensionTaxAmount>
      <UnitPrice>${local(it.unitPriceMinor)}</UnitPrice>
      <UnitPriceTaxInclusive>${local(it.unitPriceMinor)}</UnitPriceTaxInclusive>
      <ClassifiedTaxCategory><Percent>0</Percent><VATCalculationMethod>0</VATCalculationMethod></ClassifiedTaxCategory>
      <Item><Description>${esc(it.description)}</Description></Item>
    </InvoiceLine>`,
    )
    .join('\n');

  const payment =
    acc || iban
      ? `<PaymentMeans>
    <Payment>
      <PaidAmount>${totalLocal}</PaidAmount>
      <PaymentMeansCode>42</PaymentMeansCode>
      <Details>
        <PaymentDueDate>${inv.dueDate}</PaymentDueDate>
        <ID>${esc(acc ? (acc.prefix ? `${acc.prefix}-${acc.number}` : acc.number) : '')}</ID>
        <BankCode>${esc(acc?.bankCode ?? '')}</BankCode>
        <Name></Name>
        <IBAN>${esc(iban ?? '')}</IBAN>
        <BIC>${esc(supplier.swift ?? '')}</BIC>
        <VariableSymbol>${esc(variableSymbol(inv.number ?? ''))}</VariableSymbol>
      </Details>
    </Payment>
  </PaymentMeans>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="http://isdoc.cz/namespace/2013" version="6.0.2">
  <DocumentType>1</DocumentType>
  <ID>${esc(inv.number)}</ID>
  <UUID>${esc(inv.uuid)}</UUID>
  <IssuingSystem>Invoicing</IssuingSystem>
  <IssueDate>${inv.issueDate}</IssueDate>
  <VATApplicable>false</VATApplicable>
  <ElectronicPossibilityAgreementReference></ElectronicPossibilityAgreementReference>
  ${el('Note', inv.note)}
  <LocalCurrencyCode>CZK</LocalCurrencyCode>
  ${foreign ? `<ForeignCurrencyCode>${esc(inv.currency)}</ForeignCurrencyCode>` : ''}
  <CurrRate>${esc(rate)}</CurrRate>
  <RefCurrRate>1</RefCurrRate>
  <AccountingSupplierParty>
    ${party(supplier)}
  </AccountingSupplierParty>
  <AccountingCustomerParty>
    ${party(client)}
  </AccountingCustomerParty>
  <InvoiceLines>
${lines}
  </InvoiceLines>
  <TaxTotal>
    <TaxSubTotal>
      ${curr('TaxableAmount', inv.totalMinor)}
      <TaxableAmount>${totalLocal}</TaxableAmount>
      ${curr('TaxAmount', 0)}
      <TaxAmount>0.00</TaxAmount>
      ${curr('TaxInclusiveAmount', inv.totalMinor)}
      <TaxInclusiveAmount>${totalLocal}</TaxInclusiveAmount>
      ${curr('AlreadyClaimedTaxableAmount', 0)}
      <AlreadyClaimedTaxableAmount>0.00</AlreadyClaimedTaxableAmount>
      ${curr('AlreadyClaimedTaxAmount', 0)}
      <AlreadyClaimedTaxAmount>0.00</AlreadyClaimedTaxAmount>
      ${curr('AlreadyClaimedTaxInclusiveAmount', 0)}
      <AlreadyClaimedTaxInclusiveAmount>0.00</AlreadyClaimedTaxInclusiveAmount>
      ${curr('DifferenceTaxableAmount', inv.totalMinor)}
      <DifferenceTaxableAmount>${totalLocal}</DifferenceTaxableAmount>
      ${curr('DifferenceTaxAmount', 0)}
      <DifferenceTaxAmount>0.00</DifferenceTaxAmount>
      ${curr('DifferenceTaxInclusiveAmount', inv.totalMinor)}
      <DifferenceTaxInclusiveAmount>${totalLocal}</DifferenceTaxInclusiveAmount>
      <TaxCategory><Percent>0</Percent></TaxCategory>
    </TaxSubTotal>
    ${curr('TaxAmount', 0)}
    <TaxAmount>0.00</TaxAmount>
  </TaxTotal>
  <LegalMonetaryTotal>
    <TaxExclusiveAmount>${totalLocal}</TaxExclusiveAmount>
    ${curr('TaxExclusiveAmount', inv.totalMinor)}
    <TaxInclusiveAmount>${totalLocal}</TaxInclusiveAmount>
    ${curr('TaxInclusiveAmount', inv.totalMinor)}
    <AlreadyClaimedTaxExclusiveAmount>0.00</AlreadyClaimedTaxExclusiveAmount>
    ${curr('AlreadyClaimedTaxExclusiveAmount', 0)}
    <AlreadyClaimedTaxInclusiveAmount>0.00</AlreadyClaimedTaxInclusiveAmount>
    ${curr('AlreadyClaimedTaxInclusiveAmount', 0)}
    <DifferenceTaxExclusiveAmount>${totalLocal}</DifferenceTaxExclusiveAmount>
    ${curr('DifferenceTaxExclusiveAmount', inv.totalMinor)}
    <DifferenceTaxInclusiveAmount>${totalLocal}</DifferenceTaxInclusiveAmount>
    ${curr('DifferenceTaxInclusiveAmount', inv.totalMinor)}
    <PaidDepositsAmount>0.00</PaidDepositsAmount>
    ${curr('PaidDepositsAmount', 0)}
    <PayableAmount>${totalLocal}</PayableAmount>
    ${curr('PayableAmount', inv.totalMinor)}
  </LegalMonetaryTotal>
  ${payment}
</Invoice>
`;
}
