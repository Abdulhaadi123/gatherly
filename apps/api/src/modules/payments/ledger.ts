import type { LedgerReason, Prisma } from '../../generated/prisma/client.js';

export const DEFAULT_FEE_BPS = 1500;
/** People get a day after an event to say something was wrong, before its money leaves. */
const PAYOUT_WAIT_MS = 86_400_000;
const paidOutUpTo = () => new Date(Date.now() - PAYOUT_WAIT_MS);

type Tx = Prisma.TransactionClient;
interface Sale {
  paymentId: string;
  buyerId: string;
  hostId: string;
  amountMinor: number;
}

export async function platformFeeBps(tx: Tx): Promise<number> {
  const row = await tx.appSetting.findUnique({ where: { key: 'platform_fee_bps' } });
  return typeof row?.value === 'number' ? row.value : DEFAULT_FEE_BPS;
}

/**
 * A verified ticket: the buyer's money is the host's share plus the platform's fee. Money is only
 * ever moved by appending entries; balances are their sum.
 */
export async function recordSale(tx: Tx, sale: Sale): Promise<void> {
  const fee = Math.round((sale.amountMinor * (await platformFeeBps(tx))) / 10_000);
  const rows: Prisma.LedgerEntryCreateManyInput[] = [
    entry(sale, 'USER', sale.buyerId, 'DEBIT', sale.amountMinor, 'TICKET_SALE'),
    entry(sale, 'HOST', sale.hostId, 'CREDIT', sale.amountMinor - fee, 'HOST_EARNING'),
  ];
  if (fee > 0) rows.push(entry(sale, 'PLATFORM', null, 'CREDIT', fee, 'PLATFORM_FEE'));
  await tx.ledgerEntry.createMany({ data: rows });
}

/** A refund paid back: the reverse of exactly what the sale wrote, whatever the fee was then. */
export async function recordRefund(tx: Tx, paymentId: string): Promise<void> {
  const sold = await tx.ledgerEntry.findMany({
    where: { paymentId, reason: { not: 'REFUND' } },
  });
  await tx.ledgerEntry.createMany({
    data: sold.map((row) => ({
      paymentId,
      account: row.account,
      accountId: row.accountId,
      direction: row.direction === 'CREDIT' ? ('DEBIT' as const) : ('CREDIT' as const),
      amountMinor: row.amountMinor,
      currency: row.currency,
      reason: 'REFUND' as const,
    })),
  });
}

/**
 * What a host is owed. `availableMinor` leaves out every sale of an event that ended less than a day
 * ago, was cancelled, or has a refund being asked for: that money may still go back.
 */
export async function hostBalance(
  tx: Tx,
  hostId: string,
): Promise<{ balanceMinor: number; availableMinor: number }> {
  const sum = async (where: Prisma.LedgerEntryWhereInput) => {
    const rows = await tx.ledgerEntry.groupBy({
      by: ['direction'],
      where: { account: 'HOST', accountId: hostId, ...where },
      _sum: { amountMinor: true },
    });
    return rows.reduce(
      (total, row) => total + (row.direction === 'CREDIT' ? 1 : -1) * (row._sum.amountMinor ?? 0),
      0,
    );
  };
  const balanceMinor = await sum({});
  const held = await sum({
    payment: {
      event: {
        OR: [
          { endsAt: { gt: paidOutUpTo() } },
          { status: 'CANCELLED' },
          { payments: { some: { refunds: { some: { status: { in: ['OPEN', 'APPROVED'] } } } } } },
        ],
      },
    },
  });
  return { balanceMinor, availableMinor: balanceMinor - held };
}

/**
 * Every host with money that can be sent now, the most owed first: `availableMinor` of `hostBalance`
 * for all of them in one query.
 */
export async function hostsToPay(
  tx: Tx,
  limit: number,
): Promise<{ hostId: string; availableMinor: number }[]> {
  const rows = await tx.$queryRaw<{ hostId: string; available: bigint }[]>`
    WITH disputed AS (
      SELECT DISTINCT p."eventId" FROM "refund_requests" r
      JOIN "payments" p ON p."id" = r."paymentId"
      WHERE r."status" IN ('OPEN', 'APPROVED') AND p."eventId" IS NOT NULL
    )
    SELECT l."accountId" AS "hostId",
      SUM(CASE WHEN l."direction" = 'CREDIT' THEN l."amountMinor" ELSE -l."amountMinor" END)::bigint
        AS "available"
    FROM "ledger_entries" l
    LEFT JOIN "payments" p ON p."id" = l."paymentId"
    LEFT JOIN "events" e ON e."id" = p."eventId"
    WHERE l."account" = 'HOST' AND l."accountId" IS NOT NULL
      AND NOT COALESCE(e."endsAt" > ${paidOutUpTo()} OR e."status" = 'CANCELLED', false)
      AND NOT EXISTS (SELECT 1 FROM disputed d WHERE d."eventId" = e."id")
    GROUP BY l."accountId"
    HAVING SUM(CASE WHEN l."direction" = 'CREDIT' THEN l."amountMinor" ELSE -l."amountMinor" END) > 0
    ORDER BY "available" DESC, l."accountId"
    LIMIT ${limit}`;
  return rows.map((r) => ({ hostId: r.hostId, availableMinor: Number(r.available) }));
}

function entry(
  sale: Sale,
  account: 'USER' | 'HOST' | 'PLATFORM',
  accountId: string | null,
  direction: 'DEBIT' | 'CREDIT',
  amountMinor: number,
  reason: LedgerReason,
): Prisma.LedgerEntryCreateManyInput {
  return { paymentId: sale.paymentId, account, accountId, direction, amountMinor, reason };
}
