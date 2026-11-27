import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cancelInvoiceAction, deleteDraftAction, duplicateInvoiceAction, issueInvoiceAction, setPaidAction,
} from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { PageTitle, StatusBadge, displayStatus } from '@/components/ui';
import { formatDate, today } from '@/lib/dates';
import { formatMoney, formatQuantity } from '@/lib/money';
import { loadInvoiceDoc } from '@/lib/service';

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const doc = await loadInvoiceDoc(id);
  if (!doc) notFound();
  const { invoice: inv, items, client } = doc;
  const t = today();
  const status = displayStatus(inv, t);
  const money = (m: number) => formatMoney(m, inv.currency);
  const pdfUrl = `/api/invoices/${inv.id}/pdf`;

  return (
    <>
      <PageTitle title={inv.number ? `Faktura ${inv.number}` : 'Koncept faktury'}>
        <StatusBadge status={status} />
      </PageTitle>

      <div className="grid gap-3 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-2">
          <div className="card space-y-3">
            <div>
              <div className="eyebrow">Odběratel</div>
              <div className="font-medium">{client.name}</div>
              <div className="text-sm text-muted">{client.street}, {client.zip} {client.city}{client.ico ? ` · IČO ${client.ico}` : ''}</div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="eyebrow">Vystaveno</dt><dd>{formatDate(inv.issueDate)}</dd></div>
              <div><dt className="eyebrow">Splatnost</dt><dd>{formatDate(inv.dueDate)}</dd></div>
              <div><dt className="eyebrow">Jazyk</dt><dd>{inv.language === 'en' ? 'Angličtina' : 'Čeština'}</dd></div>
              <div><dt className="eyebrow">Uhrazeno</dt><dd>{inv.paidDate ? formatDate(inv.paidDate) : '—'}</dd></div>
              {inv.currency !== 'CZK' ? <div className="col-span-2"><dt className="eyebrow">Kurz a hodnota v Kč</dt><dd>{inv.exchangeRate ? `${inv.exchangeRate.replace('.', ',')} · ${formatMoney(inv.totalCzkMinor, 'CZK')}` : 'kurz ČNB se doplní při vystavení'}</dd></div> : null}
            </dl>
            <table className="w-full border-t border-line">
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className="border-b border-line align-top">
                    <td className="py-2 pr-2 text-sm">{it.description}<div className="text-xs text-muted">{formatQuantity(it.quantityMilli)} {it.unit} × {money(it.unitPriceMinor)}</div></td>
                    <td className="whitespace-nowrap py-2 text-right text-sm font-medium">{money(it.totalMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-baseline justify-between">
              <span className="eyebrow">Celkem</span>
              <span className="text-xl font-semibold tracking-tight">{money(inv.totalMinor)}</span>
            </div>
          </div>

          <div className="card space-y-3">
            <div className="eyebrow">Akce</div>
            {inv.status === 'draft' ? (
              <>
                <ActionForm action={issueInvoiceAction} confirm="Vystavit fakturu? Přidělí se jí číslo a už ji nepůjde upravit.">
                  <input type="hidden" name="id" value={inv.id} />
                  <button className="btn btn-primary w-full">Vystavit fakturu</button>
                </ActionForm>
                <Link href={`/invoices/${inv.id}/edit`} className="btn w-full">Upravit koncept</Link>
                <ActionForm action={deleteDraftAction} confirm="Opravdu smazat koncept?">
                  <input type="hidden" name="id" value={inv.id} />
                  <button className="btn btn-danger w-full">Smazat koncept</button>
                </ActionForm>
              </>
            ) : null}

            {inv.status === 'issued' && !inv.paidDate ? (
              <ActionForm action={setPaidAction}>
                <input type="hidden" name="id" value={inv.id} />
                <label className="label" htmlFor="paidDate">Datum úhrady</label>
                <div className="flex gap-2">
                  <input id="paidDate" name="paidDate" type="date" required defaultValue={t} className="input" />
                  <button className="btn btn-primary whitespace-nowrap">Označit uhrazeno</button>
                </div>
              </ActionForm>
            ) : null}
            {inv.status === 'issued' && inv.paidDate ? (
              <ActionForm action={setPaidAction}>
                <input type="hidden" name="id" value={inv.id} />
                <button className="btn w-full">Zrušit označení úhrady</button>
              </ActionForm>
            ) : null}

            <a href={pdfUrl} target="_blank" rel="noreferrer" className="btn w-full">Otevřít PDF</a>
            {inv.status !== 'draft' ? <a href={`/api/invoices/${inv.id}/isdoc`} className="btn w-full">Stáhnout ISDOC</a> : null}

            <ActionForm action={duplicateInvoiceAction}>
              <input type="hidden" name="id" value={inv.id} />
              <button className="btn w-full">Vytvořit kopii jako nový koncept</button>
            </ActionForm>

            {inv.status === 'issued' ? (
              <ActionForm action={cancelInvoiceAction} confirm="Stornovat fakturu? Číslo zůstane v řadě a faktura bude označena jako stornovaná.">
                <input type="hidden" name="id" value={inv.id} />
                <button className="btn btn-danger w-full">Stornovat</button>
              </ActionForm>
            ) : null}
          </div>
        </div>

        <div className="hidden lg:col-span-3 lg:block">
          <iframe key={`${inv.status}-${inv.paidDate}`} src={pdfUrl} title="Náhled faktury" className="h-[860px] w-full rounded-xl border border-line bg-surface" />
        </div>
      </div>
    </>
  );
}
