'use client';

import { useState } from 'react';
import { saveSettingsAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import type { Settings } from '@/db/schema';

type Fields = { companyName: string; ico: string; dic: string; street: string; city: string; zip: string; registerEntry: string };

export function SettingsForm({ s }: { s: Omit<Settings, 'passwordHash' | 'sessionSecret'> }) {
  const [f, setF] = useState<Fields>({
    companyName: s.companyName, ico: s.ico, dic: s.dic ?? '', street: s.street, city: s.city, zip: s.zip, registerEntry: s.registerEntry ?? '',
  });
  const [ares, setAres] = useState<{ loading: boolean; message?: string; error?: boolean }>({ loading: false });
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function lookup() {
    setAres({ loading: true });
    try {
      const res = await fetch(`/api/ares?ico=${encodeURIComponent(f.ico)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Načtení se nezdařilo.');
      setF({
        companyName: data.name, ico: data.ico, dic: data.dic ?? '', street: data.street, city: data.city, zip: data.zip,
        registerEntry: f.registerEntry || (data.registerFile ? `Spisová značka ${data.registerFile}` : ''),
      });
      setAres({ loading: false, message: 'Načteno z ARES. Zkontrolujte zápis v obchodním rejstříku.' });
    } catch (e) {
      setAres({ loading: false, message: e instanceof Error ? e.message : 'Načtení se nezdařilo.', error: true });
    }
  }

  return (
    <ActionForm action={saveSettingsAction} className="card space-y-4">
      <div className="eyebrow">Dodavatel</div>
      <div>
        <label className="label" htmlFor="ico">IČO</label>
        <div className="flex gap-2">
          <input id="ico" name="ico" inputMode="numeric" required className="input" value={f.ico} onChange={set('ico')} />
          <button type="button" className="btn whitespace-nowrap" onClick={lookup} disabled={ares.loading || !f.ico.trim()}>{ares.loading ? 'Načítám…' : 'Načíst z ARES'}</button>
        </div>
        {ares.message ? <p role="status" className={`mt-1 text-xs ${ares.error ? 'text-bad' : 'text-muted'}`}>{ares.message}</p> : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="companyName">Název firmy</label><input id="companyName" name="companyName" required className="input" value={f.companyName} onChange={set('companyName')} /></div>
        <div><label className="label" htmlFor="street">Ulice a číslo</label><input id="street" name="street" className="input" value={f.street} onChange={set('street')} /></div>
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2"><label className="label" htmlFor="city">Město</label><input id="city" name="city" className="input" value={f.city} onChange={set('city')} /></div>
          <div><label className="label" htmlFor="zip">PSČ</label><input id="zip" name="zip" className="input" value={f.zip} onChange={set('zip')} /></div>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="registerEntry">Zápis v obchodním rejstříku (tiskne se v patičce faktury)</label>
          <textarea id="registerEntry" name="registerEntry" rows={2} className="input" value={f.registerEntry} onChange={set('registerEntry')}
            placeholder="Společnost je zapsána v obchodním rejstříku vedeném Městským soudem v Praze, oddíl C, vložka …" />
        </div>
        <div><label className="label" htmlFor="dic">DIČ (jen pokud je přiděleno)</label><input id="dic" name="dic" className="input" value={f.dic} onChange={set('dic')} /></div>
        <div className="self-end text-sm text-muted">Režim DPH: <strong className="text-ink">neplátce</strong>. Na fakturách se tiskne „Dodavatel není plátcem DPH.“</div>
      </div>

      <div className="eyebrow pt-2">Platební údaje a kontakt</div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="bankAccount">Číslo účtu (např. 123456789/0100)</label><input id="bankAccount" name="bankAccount" className="input" defaultValue={s.bankAccount ?? ''} /></div>
        <div><label className="label" htmlFor="iban">IBAN (nepovinné, jinak se dopočítá)</label><input id="iban" name="iban" className="input" defaultValue={s.iban ?? ''} /></div>
        <div><label className="label" htmlFor="swift">BIC / SWIFT</label><input id="swift" name="swift" className="input" defaultValue={s.swift ?? ''} /></div>
        <div><label className="label" htmlFor="email">E-mail</label><input id="email" name="email" type="email" className="input" defaultValue={s.email ?? ''} /></div>
        <div><label className="label" htmlFor="phone">Telefon</label><input id="phone" name="phone" className="input" defaultValue={s.phone ?? ''} /></div>
        <div><label className="label" htmlFor="web">Web</label><input id="web" name="web" className="input" defaultValue={s.web ?? ''} /></div>
      </div>

      <div className="eyebrow pt-2">Faktury</div>
      <div className="grid gap-4 sm:grid-cols-4">
        <div><label className="label" htmlFor="defaultDueDays">Splatnost (dní)</label><input id="defaultDueDays" name="defaultDueDays" inputMode="numeric" required className="input" defaultValue={s.defaultDueDays} /></div>
        <div><label className="label" htmlFor="numberPrefix">Prefix čísla</label><input id="numberPrefix" name="numberPrefix" maxLength={6} className="input" defaultValue={s.numberPrefix} /></div>
        <div><label className="label" htmlFor="accentColor">Barva faktury</label><input id="accentColor" name="accentColor" type="color" className="input h-[38px] p-1" defaultValue={s.accentColor} /></div>
        <div><label className="label" htmlFor="pohodaAccounting">Předkontace (Pohoda)</label><input id="pohodaAccounting" name="pohodaAccounting" placeholder="dle účetní" className="input" defaultValue={s.pohodaAccounting ?? ''} /></div>
      </div>
      <button className="btn btn-primary">Uložit nastavení</button>
    </ActionForm>
  );
}
