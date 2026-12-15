import { NavLinks } from '@/components/nav-links';

export default function DashboardLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-e border-border bg-surface p-4 md:flex">
        <div className="px-3 pt-2 text-lg font-extrabold">Gatherly Admin</div>
        <NavLinks />
        <p className="mt-auto px-3 text-xs text-muted">
          Phase 0 shell. Sign-in and every module arrive in the phase shown next to it.
        </p>
      </aside>
      <main className="flex-1 p-6 md:p-10">{children}</main>
    </div>
  );
}
