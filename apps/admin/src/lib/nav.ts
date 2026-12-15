/**
 * The admin panel's modules. Live pages (Phase 1) are listed in LIVE_NAV; later phases are
 * placeholders in ADMIN_SECTIONS, each tied to the product phase that builds it. `features` is the
 * checklist of what the module must cover, shown on its placeholder page until it is built.
 */
export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR' | 'FINANCE' | 'SUPPORT';

export interface AdminSection {
  slug: string;
  label: string;
  phase: number;
  summary: string;
  features: string[];
}

/** Screens that exist now. Roles mirror the API (SUPER_ADMIN sees everything). */
export const LIVE_NAV: ReadonlyArray<{ href: string; label: string; roles: readonly AdminRole[] }> =
  [
    { href: '/users', label: 'People', roles: ['ADMIN', 'MODERATOR', 'SUPPORT'] },
    { href: '/requests', label: 'Change requests', roles: ['ADMIN', 'SUPPORT'] },
    { href: '/reports', label: 'Reports', roles: ['ADMIN', 'MODERATOR'] },
    { href: '/audit', label: 'Audit log', roles: ['ADMIN'] },
  ];

export function canSee(role: AdminRole, allowed: readonly AdminRole[]): boolean {
  return role === 'SUPER_ADMIN' || allowed.includes(role);
}

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    slug: 'circles',
    label: 'Circles',
    phase: 2,
    summary: 'Community approval and content moderation.',
    features: [
      'Circle creation approval queue',
      'Post and comment moderation',
      'Reports queue with take-down actions',
    ],
  },
  {
    slug: 'events',
    label: 'Events',
    phase: 3,
    summary: 'Events, featured listings and host quality.',
    features: [
      'Featured events',
      'Hostless auto-generated events',
      'User tiers (Tier 1 only events)',
      'Host ratings and top-host ranking',
    ],
  },
  {
    slug: 'payments',
    label: 'Payments',
    phase: 3,
    summary: 'Ticket payment verification, refunds and host payouts.',
    features: [
      'Ticket payment verification',
      'Refund requests',
      'Host payout accounts and payouts (85% host share)',
      'Ledger and reconciliation',
    ],
  },
  {
    slug: 'verification',
    label: 'Verification',
    phase: 6,
    summary: 'Face check and trust.',
    features: ['Photo verification review', 'Trust score overrides', 'Appeals'],
  },
  {
    slug: 'subscriptions',
    label: 'Subscriptions',
    phase: 5,
    summary: 'Meet Plus and profile boosts.',
    features: ['Active subscriptions', 'Boost purchases', 'Refund review'],
  },
  {
    slug: 'thrift',
    label: 'Thrift',
    phase: 8,
    summary: 'Marketplace listing review.',
    features: ['Listing review queue', 'Report handling'],
  },
  {
    slug: 'growth',
    label: 'Growth',
    phase: 8,
    summary: 'Promos, campaigns and the weekly recap.',
    features: ['Promos', 'Push campaigns', 'Weekly recap', 'Advertising and sponsors'],
  },
];

export function findSection(slug: string): AdminSection | undefined {
  return ADMIN_SECTIONS.find((s) => s.slug === slug);
}
