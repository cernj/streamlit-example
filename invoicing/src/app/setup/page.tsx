import { redirect } from 'next/navigation';
import { setupAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { getSettings } from '@/lib/service';

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const s = await getSettings();
  if (s.passwordHash) redirect('/login');
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">První spuštění</h1>
      <p className="mb-6 text-sm text-muted">Zvolte heslo, kterým se budete do fakturace přihlašovat. Poté vyplníte údaje o firmě.</p>
      <ActionForm action={setupAction} className="card space-y-4">
        {process.env.SETUP_TOKEN ? (
          <div>
            <label className="label" htmlFor="setupToken">Instalační kód</label>
            <input id="setupToken" name="setupToken" required autoComplete="off" className="input" />
          </div>
        ) : null}
        <div>
          <label className="label" htmlFor="password">Heslo (alespoň 10 znaků)</label>
          <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password2">Heslo znovu</label>
          <input id="password2" name="password2" type="password" autoComplete="new-password" required minLength={10} className="input" />
        </div>
        <button className="btn btn-primary w-full">Vytvořit přístup</button>
      </ActionForm>
    </main>
  );
}
