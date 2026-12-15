import { Suspense } from 'react';
import { NavLinks, type NavItem } from '@/components/nav-links';
import { call } from '@/lib/api';
import { logoutAction } from '@/lib/actions';
import { ADMIN_SECTIONS, LIVE_NAV, canSee } from '@/lib/nav';

/** Reads the session (a cookie), so it must stream inside Suspense; the redirect to /login happens in `call`. */
async function Shell({ children }: { children: React.ReactNode }) {
  const admin = await call((api) => api.GET('/v1/admin/auth/me'));

  const items: NavItem[] = [
    { href: '/', label: 'Overview' },
    ...LIVE_NAV.filter((item) => canSee(admin.role, item.roles)).map((item) => ({
      href: item.href,
      label: item.label,
    })),
    ...ADMIN_SECTIONS.map((s) => ({ href: `/${s.slug}`, label: s.label, phase: s.phase })),
  ];

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-e border-border bg-surface p-4 md:flex">
        <div className="px-3 pt-2 text-lg font-extrabold">Gatherly Admin</div>
        <NavLinks items={items} />
        <div className="mt-auto flex flex-col gap-2 px-3 text-sm">
          <div>
            <p className="font-semibold">{admin.displayName}</p>
            <p className="text-xs text-muted">{admin.role.replaceAll('_', ' ').toLowerCase()}</p>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-full border border-border px-4 py-1.5 text-xs font-semibold hover:bg-surface-muted"
            >
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="flex-1 p-6 md:p-10">{children}</main>
    </div>
  );
}

export default function DashboardLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<div className="p-10 text-muted">Loading…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
