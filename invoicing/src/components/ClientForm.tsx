'use client';

import { useState } from 'react';
import { saveClientAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import type { Client } from '@/db/schema';

type Fields = { name: string; ico: string; dic: string; street: string; city: string; zip: string; country: string };

export function ClientForm({ client }: { client?: Client }) {
  const [f, setF] = useState<Fields>({
    name: client?.name ?? '', ico: client?.ico ?? '', dic: client?.dic ?? '', street: client?.street ?? '',
    city: client?.city ?? '', zip: client?.zip ?? '', country: client?.country ?? 'CZ',
  });
  const [ares, setAres] = useState<{ loading: boolean; message?: string; error?: boolean }>({ loading: false });
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function lookup() {
    setAres({ loading: true });
    try {
      const res = await fetch(`/api/ares?ico=${encodeURIComponent(f.ico)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Načtení se nezdařilo.');
      setF({ name: data.name, ico: data.ico, dic: data.dic ?? '', street: data.street, city: data.city, zip: data.zip, country: data.country });
      setAres({ loading: false, message: data.dic ? 'Načteno z ARES.' : 'Načteno z ARES. Subjekt nemá v ARES uvedeno DIČ.' });
    } catch (e) {
      setAres({ loading: false, message: e instanceof Error ? e.message : 'Načtení se nezdařilo.', error: true });
    }
  }

  return (
    <ActionForm action={saveClientAction} className="card max-w-2xl space-y-4">
      {client ? <input type="hidden" name="id" value={client.id} /> : null}
      <div>
        <label className="label" htmlFor="ico">IČO</label>
        <div className="flex gap-2">
          <input id="ico" name="ico" inputMode="numeric" className="input" value={f.ico} onChange={set('ico')}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void lookup(); } }} />
          <button type="button" className="btn whitespace-nowrap" onClick={lookup} disabled={ares.loading || !f.ico.trim()}>
            {ares.loading ? 'Načítám…' : 'Načíst z ARES'}
          </button>
        </div>
        {ares.message ? <p role="status" className={`mt-1 text-xs ${ares.error ? 'text-bad' : 'text-muted'}`}>{ares.message}</p> : null}
      </div>
      <div>
        <label className="label" htmlFor="name">Název</label>
        <input id="name" name="name" required className="input" value={f.name} onChange={set('name')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="dic">DIČ</label><input id="dic" name="dic" className="input" value={f.dic} onChange={set('dic')} /></div>
        <div><label className="label" htmlFor="street">Ulice a číslo</label><input id="street" name="street" className="input" value={f.street} onChange={set('street')} /></div>
        <div><label className="label" htmlFor="city">Město</label><input id="city" name="city" className="input" value={f.city} onChange={set('city')} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label" htmlFor="zip">PSČ</label><input id="zip" name="zip" className="input" value={f.zip} onChange={set('zip')} /></div>
          <div><label className="label" htmlFor="country">Země (kód)</label><input id="country" name="country" maxLength={2} className="input uppercase" value={f.country} onChange={set('country')} /></div>
        </div>
        <div><label className="label" htmlFor="email">E-mail</label><input id="email" name="email" type="email" className="input" defaultValue={client?.email ?? ''} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="language">Jazyk faktur</label>
            <select id="language" name="language" className="input" defaultValue={client?.language ?? 'cs'}>
              <option value="cs">Čeština</option>
              <option value="en">Angličtina</option>
            </select>
          </div>
          <div><label className="label" htmlFor="dueDays">Splatnost (dní)</label><input id="dueDays" name="dueDays" inputMode="numeric" placeholder="výchozí" className="input" defaultValue={client?.dueDays ?? ''} /></div>
        </div>
      </div>
      {f.country.toUpperCase() !== 'CZ' && f.country.length === 2 ? (
        <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          ⚠ Zahraniční klient. Poskytnutí služby osobě povinné k dani v jiném státě EU může z neplátce udělat identifikovanou osobu. Před první fakturou to ověřte s účetní.
        </p>
      ) : null}
      <div><label className="label" htmlFor="note">Interní poznámka</label><textarea id="note" name="note" rows={2} className="input" defaultValue={client?.note ?? ''} /></div>
      {client ? (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="archived" defaultChecked={client.archived} /> Archivovat (nenabízet u nových faktur)</label>
      ) : null}
      <button className="btn btn-primary">Uložit klienta</button>
    </ActionForm>
  );
}
