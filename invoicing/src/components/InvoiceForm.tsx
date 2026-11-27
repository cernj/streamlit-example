'use client';

import { useMemo, useState } from 'react';
import { saveInvoiceAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';

type ClientOption = { id: number; name: string; language: string; dueDays: number | null; country: string };
type Item = { description: string; quantity: string; unit: string; unitPrice: string };

export type InvoiceFormInitial = {
  id?: number;
  clientId: number | null;
  language: string;
  currency: string;
  exchangeRate: string;
  issueDate: string;
  dueDate: string;
  orderNumber: string;
  note: string;
  items: Item[];
};

const num = (s: string) => {
  const v = Number(s.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : 0;
};

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function InvoiceForm({ clients, initial, defaultDueDays }: { clients: ClientOption[]; initial: InvoiceFormInitial; defaultDueDays: number }) {
  const [clientId, setClientId] = useState<number | ''>(initial.clientId ?? '');
  const [language, setLanguage] = useState(initial.language);
  const [currency, setCurrency] = useState(initial.currency);
  const [issueDate, setIssueDate] = useState(initial.issueDate);
  const [dueDate, setDueDate] = useState(initial.dueDate);
  const [items, setItems] = useState<Item[]>(initial.items.length ? initial.items : [{ description: '', quantity: '1', unit: '', unitPrice: '' }]);

  const client = clients.find((c) => c.id === clientId);
  const dueDays = client?.dueDays ?? defaultDueDays;
  const total = useMemo(() => items.reduce((a, it) => a + Math.round(num(it.quantity) * num(it.unitPrice) * 100) / 100, 0), [items]);
  const money = new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'cs-CZ', { style: 'currency', currency });

  const setItem = (i: number, k: keyof Item, v: string) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  return (
    <ActionForm action={saveInvoiceAction} className="space-y-3">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <input type="hidden" name="items" value={JSON.stringify(items.filter((it) => it.description.trim() || it.unitPrice.trim()))} />

      <div className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="clientId">Odběratel</label>
          <select id="clientId" name="clientId" required className="input" value={clientId}
            onChange={(e) => {
              const id = Number(e.target.value);
              const c = clients.find((x) => x.id === id);
              setClientId(id);
              if (c) {
                setLanguage(c.language);
                setDueDate(addDays(issueDate, c.dueDays ?? defaultDueDays));
              }
            }}>
            <option value="" disabled>Vyberte klienta</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="language">Jazyk faktury</label>
          <select id="language" name="language" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="cs">Čeština</option>
            <option value="en">Angličtina</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="currency">Měna</label>
          <select id="currency" name="currency" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="CZK">CZK</option>
            <option value="EUR">EUR</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="issueDate">Datum vystavení</label>
          <input id="issueDate" name="issueDate" type="date" required className="input" value={issueDate}
            onChange={(e) => { setIssueDate(e.target.value); setDueDate(addDays(e.target.value, dueDays)); }} />
        </div>
        <div>
          <label className="label" htmlFor="dueDate">Datum splatnosti</label>
          <input id="dueDate" name="dueDate" type="date" required className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="orderNumber">Číslo objednávky</label>
          <input id="orderNumber" name="orderNumber" className="input" defaultValue={initial.orderNumber} />
        </div>
        {currency !== 'CZK' ? (
          <div>
            <label className="label" htmlFor="exchangeRate">Kurz (Kč za 1 {currency})</label>
            <input id="exchangeRate" name="exchangeRate" inputMode="decimal" placeholder="kurz ČNB při vystavení" className="input" defaultValue={initial.exchangeRate} />
          </div>
        ) : null}
      </div>

      {client && client.country !== 'CZ' ? (
        <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          ⚠ Zahraniční odběratel ({client.country}). Jako neplátce DPH si před vystavením ověřte s účetní, zda nevzniká povinnost registrace identifikované osoby.
        </p>
      ) : null}

      <div className="card">
        <div className="eyebrow mb-3">Položky</div>
        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 border-b border-line pb-3 last:border-0 last:pb-0">
              <div className="col-span-12 lg:col-span-6">
                <label className="label lg:sr-only" htmlFor={`d${i}`}>Popis</label>
                <textarea id={`d${i}`} rows={1} placeholder="Popis položky" className="input" value={it.description} onChange={(e) => setItem(i, 'description', e.target.value)} />
              </div>
              <div className="col-span-3 lg:col-span-1">
                <label className="label lg:sr-only" htmlFor={`q${i}`}>Množství</label>
                <input id={`q${i}`} inputMode="decimal" placeholder="Množ." className="input text-right" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
              </div>
              <div className="col-span-3 lg:col-span-1">
                <label className="label lg:sr-only" htmlFor={`u${i}`}>MJ</label>
                <input id={`u${i}`} placeholder="MJ" maxLength={10} className="input" value={it.unit} onChange={(e) => setItem(i, 'unit', e.target.value)} />
              </div>
              <div className="col-span-4 lg:col-span-2">
                <label className="label lg:sr-only" htmlFor={`p${i}`}>Cena za MJ</label>
                <input id={`p${i}`} inputMode="decimal" placeholder="Cena za MJ" className="input text-right" value={it.unitPrice} onChange={(e) => setItem(i, 'unitPrice', e.target.value)} />
              </div>
              <div className="col-span-2 flex items-end justify-end gap-2 lg:col-span-2 lg:items-center">
                <span className="hidden text-sm font-medium lg:inline">{money.format(Math.round(num(it.quantity) * num(it.unitPrice) * 100) / 100)}</span>
                <button type="button" className="btn px-2.5" aria-label={`Odebrat položku ${i + 1}`} disabled={items.length === 1}
                  onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className="btn" onClick={() => setItems([...items, { description: '', quantity: '1', unit: '', unitPrice: '' }])}>+ Přidat položku</button>
          <div className="text-right">
            <div className="eyebrow">Celkem</div>
            <div className="text-xl font-semibold tracking-tight">{money.format(total)}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <label className="label" htmlFor="note">Poznámka na faktuře</label>
        <textarea id="note" name="note" rows={2} className="input" defaultValue={initial.note} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary">Uložit koncept</button>
        <span className="text-xs text-muted">Číslo faktury se přidělí až při vystavení. Koncept lze libovolně upravovat.</span>
      </div>
    </ActionForm>
  );
}
