import { logoutAction } from '@/app/actions';
import { Nav } from '@/components/Nav';
import { requireAuth } from '@/lib/auth';
import { getSettings } from '@/lib/service';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="py-4">
        <div className="flex items-center justify-between gap-4">
          <span className="truncate text-sm font-semibold tracking-tight">{s.companyName || 'Fakturace'}</span>
          <form action={logoutAction}>
            <button className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-muted hover:text-ink">Odhlásit</button>
          </form>
        </div>
        <div className="-mx-4 mt-2 px-4"><Nav /></div>
      </header>
      <main>{children}</main>
    </div>
  );
}
