'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  href: string;
  label: string;
  /** Phase badge for placeholders; omitted for live pages. */
  phase?: number;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={
              'flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ' +
              (active ? 'bg-primary text-white' : 'text-foreground hover:bg-surface-muted')
            }
          >
            <span>{item.label}</span>
            {item.phase ? (
              <span
                className={
                  'rounded-full px-2 py-0.5 text-[11px] ' +
                  (active ? 'bg-white/20' : 'bg-primary-soft text-primary')
                }
              >
                P{item.phase}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
