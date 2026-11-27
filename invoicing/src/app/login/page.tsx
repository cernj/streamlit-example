import { redirect } from 'next/navigation';
import { loginAction } from '@/app/actions';
import { ActionForm } from '@/components/ActionForm';
import { isAuthenticated } from '@/lib/auth';
import { getSettings } from '@/lib/service';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const s = await getSettings();
  if (!s.passwordHash) redirect('/setup');
  if (await isAuthenticated()) redirect('/');
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Fakturace</h1>
      <p className="mb-6 text-sm text-muted">{s.companyName || 'Přihlášení'}</p>
      <ActionForm action={loginAction} className="card space-y-4">
        <div>
          <label className="label" htmlFor="password">Heslo</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="input" />
        </div>
        <button className="btn btn-primary w-full">Přihlásit se</button>
      </ActionForm>
    </main>
  );
}
