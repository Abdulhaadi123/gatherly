/**
 * The admin panel's modules, each tied to the product phase that builds it.
 * `features` is the checklist of what that module must cover (taken from the
 * reference app study), shown on its placeholder page until it is built.
 */
export interface AdminSection {
  slug: string;
  label: string;
  phase: number;
  summary: string;
  features: string[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    slug: 'users',
    label: 'Users',
    phase: 1,
    summary: 'Accounts, profile approval and moderation actions.',
    features: [
      'Profile approval queue (approve / reject with reason)',
      'Name and gender change requests',
      'Ban, suspend and restore accounts',
      'Audit log of every admin action',
    ],
  },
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
