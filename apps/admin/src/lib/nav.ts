export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'FINANCE' | 'SUPPORT';

/** The panel's pages. Roles mirror the API, which enforces them (SUPER_ADMIN sees everything). */
export const NAV: ReadonlyArray<{ href: string; label: string; roles: readonly AdminRole[] }> = [
  { href: '/users', label: 'People', roles: ['ADMIN', 'MODERATOR', 'SUPPORT'] },
  { href: '/circles', label: 'Circles', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/events', label: 'Events', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/posts', label: 'Posts', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/thrift', label: 'Thrift', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/requests', label: 'Change requests', roles: ['ADMIN', 'SUPPORT'] },
  { href: '/reports', label: 'Reports', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/words', label: 'Blocked words', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/verification', label: 'Face checks', roles: ['ADMIN', 'MODERATOR'] },
  { href: '/appeals', label: 'Appeals', roles: ['ADMIN'] },
  { href: '/payments', label: 'Payments', roles: ['ADMIN', 'FINANCE'] },
  { href: '/subscriptions', label: 'Subscriptions', roles: ['ADMIN', 'FINANCE'] },
  { href: '/growth', label: 'Growth', roles: ['ADMIN'] },
  { href: '/audit', label: 'Audit log', roles: ['ADMIN'] },
];

export function canSee(role: AdminRole, allowed: readonly AdminRole[]): boolean {
  return role === 'SUPER_ADMIN' || allowed.includes(role);
}
