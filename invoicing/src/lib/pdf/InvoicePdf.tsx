import path from 'node:path';
import React from 'react';
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import QRCode from 'qrcode';
import type { PartySnapshot } from '@/db/schema';
import { buildSpayd, resolveIban } from '@/lib/bank';
import { formatDate } from '@/lib/dates';
import { countryName, invoiceLabels } from '@/lib/labels';
import { formatMoney, formatQuantity } from '@/lib/money';
import { variableSymbol } from '@/lib/numbering';
import type { InvoiceDoc, Lang } from '@/lib/types';

const fontDir = path.join(process.cwd(), 'assets', 'fonts');
Font.register({
  family: 'Inter',
  fonts: [
    { src: path.join(fontDir, 'Inter_400Regular.ttf'), fontWeight: 400 },
    { src: path.join(fontDir, 'Inter_600SemiBold.ttf'), fontWeight: 600 },
    { src: path.join(fontDir, 'Inter_700Bold.ttf'), fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);

const INK = '#16202b';
const MUTED = '#667085';
const LINE = '#e3e7ed';

const s = StyleSheet.create({
  page: { fontFamily: 'Inter', fontSize: 9, color: INK, paddingTop: 44, paddingBottom: 70, paddingHorizontal: 44, lineHeight: 1.45 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 14 },
  company: { fontSize: 15, fontWeight: 700, letterSpacing: -0.2 },
  docTitle: { fontSize: 9, color: MUTED, textTransform: 'uppercase', letterSpacing: 1.6, textAlign: 'right' },
  docNumber: { fontSize: 20, fontWeight: 700, textAlign: 'right', letterSpacing: -0.3, lineHeight: 1.15 },
  rule: { height: 2, marginBottom: 22 },
  parties: { flexDirection: 'row', gap: 28, marginBottom: 22 },
  party: { flex: 1 },
  eyebrow: { fontSize: 7.5, color: MUTED, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 5 },
  partyName: { fontSize: 11, fontWeight: 600, marginBottom: 3 },
  muted: { color: MUTED },
  meta: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: LINE, paddingVertical: 10, marginBottom: 22 },
  metaCell: { flex: 1 },
  metaValue: { fontSize: 10, fontWeight: 600 },
  th: { flexDirection: 'row', borderBottomWidth: 1, borderColor: INK, paddingBottom: 5, marginBottom: 2 },
  thText: { fontSize: 7.5, color: MUTED, textTransform: 'uppercase', letterSpacing: 1 },
  tr: { flexDirection: 'row', borderBottomWidth: 1, borderColor: LINE, paddingVertical: 7 },
  cDesc: { flex: 1, paddingRight: 10 },
  cQty: { width: 58, textAlign: 'right' },
  cUnit: { width: 40, paddingLeft: 8 },
  cPrice: { width: 86, textAlign: 'right' },
  cTotal: { width: 92, textAlign: 'right' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, gap: 28 },
  payBox: { flex: 1 },
  payRow: { flexDirection: 'row', marginBottom: 2 },
  payKey: { width: 100, color: MUTED },
  totalBox: { width: 218 },
  totalInner: { borderRadius: 6, paddingVertical: 12, paddingHorizontal: 14 },
  totalLabel: { fontSize: 8, color: '#ffffff', opacity: 0.85, textTransform: 'uppercase', letterSpacing: 1.2 },
  totalValue: { fontSize: 18, fontWeight: 700, color: '#ffffff', lineHeight: 1.25 },
  qrWrap: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  qr: { width: 82, height: 82 },
  note: { marginTop: 22 },
  footer: { position: 'absolute', left: 44, right: 44, bottom: 30, borderTopWidth: 1, borderColor: LINE, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: MUTED },
  watermark: { position: 'absolute', top: 330, left: 0, right: 0, textAlign: 'center', fontSize: 86, fontWeight: 700, color: '#000000', opacity: 0.06, transform: 'rotate(-28deg)' },
});

function PartyBlock({ title, p, lang }: { title: string; p: PartySnapshot; lang: Lang }) {
  const l = invoiceLabels[lang];
  return (
    <View style={s.party}>
      <Text style={s.eyebrow}>{title}</Text>
      <Text style={s.partyName}>{p.name}</Text>
      <Text>{p.street}</Text>
      <Text>{[p.zip, p.city].filter(Boolean).join(' ')}</Text>
      {(p.country !== 'CZ' || lang === 'en') && <Text>{countryName(p.country, lang)}</Text>}
      <View style={{ marginTop: 5 }}>
        {p.ico ? <Text><Text style={s.muted}>{l.ico}: </Text>{p.ico}</Text> : null}
        {p.dic ? <Text><Text style={s.muted}>{l.dic}: </Text>{p.dic}</Text> : null}
      </View>
    </View>
  );
}

export async function renderInvoicePdf(doc: InvoiceDoc, accent = '#1f3a5f'): Promise<Buffer> {
  const { invoice: inv, items, supplier, client } = doc;
  const lang = (inv.language === 'en' ? 'en' : 'cs') as Lang;
  const l = invoiceLabels[lang];
  const money = (minor: number) => formatMoney(minor, inv.currency, lang);
  const vs = inv.number ? variableSymbol(inv.number) : '';
  const iban = resolveIban(supplier.iban, supplier.bankAccount);
  const payable = inv.status === 'issued' && !inv.paidDate;
  const watermark = inv.status === 'draft' ? l.draft : inv.status === 'cancelled' ? l.cancelled : null;

  let qr: string | null = null;
  if (payable && iban && inv.totalMinor > 0) {
    const spayd = buildSpayd({
      iban, amountMinor: inv.totalMinor, currency: inv.currency, variableSymbol: vs, dueDate: inv.dueDate,
      message: `${l.title} ${inv.number}`,
    });
    qr = await QRCode.toDataURL(spayd, { errorCorrectionLevel: 'M', margin: 0, width: 400 });
  }

  const contact = [supplier.email, supplier.phone, supplier.web].filter(Boolean).join('  ·  ');

  return renderToBuffer(
    <Document title={`${l.title} ${inv.number ?? ''}`.trim()} author={supplier.name} language={lang}>
      <Page size="A4" style={s.page}>
        {watermark ? <Text style={s.watermark} fixed>{watermark}</Text> : null}

        <View style={s.header}>
          <Text style={s.company}>{supplier.name}</Text>
          <View>
            <Text style={s.docTitle}>{l.title}</Text>
            <Text style={s.docNumber}>{inv.number ?? '—'}</Text>
          </View>
        </View>
        <View style={[s.rule, { backgroundColor: accent }]} />

        <View style={s.parties}>
          <PartyBlock title={l.supplier} p={supplier} lang={lang} />
          <PartyBlock title={l.customer} p={client} lang={lang} />
        </View>

        <View style={s.meta}>
          <View style={s.metaCell}><Text style={s.eyebrow}>{l.issueDate}</Text><Text style={s.metaValue}>{formatDate(inv.issueDate, lang)}</Text></View>
          <View style={s.metaCell}><Text style={s.eyebrow}>{l.dueDate}</Text><Text style={s.metaValue}>{formatDate(inv.dueDate, lang)}</Text></View>
          <View style={s.metaCell}><Text style={s.eyebrow}>{l.paymentMethod}</Text><Text style={s.metaValue}>{l.bankTransfer}</Text></View>
          {inv.orderNumber ? <View style={s.metaCell}><Text style={s.eyebrow}>{l.order}</Text><Text style={s.metaValue}>{inv.orderNumber}</Text></View> : null}
        </View>

        <View style={s.th} fixed>
          <Text style={[s.thText, s.cDesc]}>{l.description}</Text>
          <Text style={[s.thText, s.cQty]}>{l.quantity}</Text>
          <Text style={[s.thText, s.cUnit]}>{l.unit}</Text>
          <Text style={[s.thText, s.cPrice]}>{l.unitPrice}</Text>
          <Text style={[s.thText, s.cTotal]}>{l.amount}</Text>
        </View>
        {items.map((it) => (
          <View style={s.tr} key={it.id} wrap={false}>
            <Text style={s.cDesc}>{it.description}</Text>
            <Text style={s.cQty}>{formatQuantity(it.quantityMilli, lang)}</Text>
            <Text style={[s.cUnit, s.muted]}>{it.unit}</Text>
            <Text style={s.cPrice}>{money(it.unitPriceMinor)}</Text>
            <Text style={[s.cTotal, { fontWeight: 600 }]}>{money(it.totalMinor)}</Text>
          </View>
        ))}

        <View style={s.summary} wrap={false}>
          <View style={s.payBox}>
            <Text style={s.eyebrow}>{l.payment}</Text>
            {supplier.bankAccount ? <View style={s.payRow}><Text style={s.payKey}>{l.account}</Text><Text>{supplier.bankAccount}</Text></View> : null}
            {iban ? <View style={s.payRow}><Text style={s.payKey}>IBAN</Text><Text>{iban.replace(/(.{4})/g, '$1 ').trim()}</Text></View> : null}
            {supplier.swift ? <View style={s.payRow}><Text style={s.payKey}>BIC / SWIFT</Text><Text>{supplier.swift}</Text></View> : null}
            {vs ? <View style={s.payRow}><Text style={s.payKey}>{l.variableSymbol}</Text><Text style={{ fontWeight: 600 }}>{vs}</Text></View> : null}
            {inv.currency !== 'CZK' && inv.exchangeRate ? <View style={s.payRow}><Text style={s.payKey}>{l.rate}</Text><Text>1 {inv.currency} = {inv.exchangeRate.replace('.', lang === 'cs' ? ',' : '.')} CZK</Text></View> : null}
            {qr ? (
              <View style={s.qrWrap}>
                <Image src={qr} style={s.qr} />
                <Text style={[s.muted, { fontSize: 8 }]}>{l.qr}</Text>
              </View>
            ) : null}
          </View>
          <View style={s.totalBox}>
            <View style={[s.totalInner, { backgroundColor: accent }]}>
              <Text style={s.totalLabel}>{inv.paidDate ? l.paid : l.totalDue}</Text>
              <Text style={s.totalValue}>{money(inv.totalMinor)}</Text>
            </View>
            {!supplier.vatPayer ? <Text style={[s.muted, { marginTop: 8, fontSize: 8 }]}>{l.nonPayer}</Text> : null}
          </View>
        </View>

        {inv.note ? <Text style={s.note}>{inv.note}</Text> : null}

        <View style={s.footer} fixed>
          <View style={{ flex: 1, paddingRight: 12 }}>
            {supplier.registerEntry ? <Text>{supplier.registerEntry}</Text> : null}
            {contact ? <Text>{contact}</Text> : null}
          </View>
          <Text render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${l.page} ${pageNumber} / ${totalPages}` : '')} />
        </View>
      </Page>
    </Document>,
  );
}
