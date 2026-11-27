import { changePasswordAction, seriesInfo, setSeriesAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { SettingsForm } from '@/components/SettingsForm';
import { PageTitle } from '@/components/ui';
import { formatInvoiceNumber } from '@/lib/numbering';
import { getSettings } from '@/lib/service';

export default async function SettingsPage() {
  const { passwordHash: _p, sessionSecret: _s, ...s } = await getSettings();
  const series = await seriesInfo();
  return (
    <>
      <PageTitle title="Nastavení" />
      <div className="max-w-3xl space-y-3">
        <SettingsForm s={s} />

        <ActionForm action={setSeriesAction} className="card space-y-3">
          <div className="eyebrow">Číselná řada {series.year}</div>
          <p className="text-sm text-muted">
            Další faktura dostane číslo <strong className="text-ink">{formatInvoiceNumber(s.numberPrefix, series.year, series.last + 1)}</strong>.
            Pokud jste letos už vystavovali faktury jinde, zadejte poslední použité pořadové číslo. Řadu lze posunout jen dopředu.
          </p>
          <div className="flex max-w-sm gap-2">
            <input name="lastNumber" inputMode="numeric" required defaultValue={series.last} aria-label="Poslední použité pořadové číslo" className="input" />
            <button className="btn whitespace-nowrap">Nastavit řadu</button>
          </div>
        </ActionForm>

        <ActionForm action={changePasswordAction} className="card space-y-3">
          <div className="eyebrow">Změna hesla</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="current">Současné heslo</label><input id="current" name="current" type="password" autoComplete="current-password" required className="input" /></div>
            <div><label className="label" htmlFor="password">Nové heslo (alespoň 10 znaků)</label><input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" /></div>
          </div>
          <button className="btn">Změnit heslo</button>
        </ActionForm>
      </div>
    </>
  );
}
