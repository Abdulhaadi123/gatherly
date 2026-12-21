import type { Metadata } from 'next';
import Link from 'next/link';
import { ConfirmForm, ReasonForm, TextActionForm } from '@/components/forms';
import { Card, Empty, NextPage, PageTitle, dateTime } from '@/components/ui';
import {
  payOutAction,
  paymentInstructionsAction,
  refundAction,
  rejectPaymentAction,
  verifyPaymentAction,
} from '@/lib/actions';
import { call } from '@/lib/api';

export const metadata: Metadata = { title: 'Payments' };

const TABS = ['receipts', 'refunds', 'to-send', 'payouts', 'settings'] as const;
const LABEL = {
  receipts: 'Receipts to check',
  refunds: 'Refund requests',
  'to-send': 'Refunds to send',
  payouts: 'Host payouts',
  settings: 'Where buyers pay',
} as const;

const rupees = (minor: number) => `Rs ${(minor / 100).toLocaleString('en-PK')}`;

export default async function PaymentsPage({ searchParams }: PageProps<'/payments'>) {
  const params = await searchParams;
  const tab = TABS.find((t) => t === params.tab) ?? 'receipts';
  const cursor = typeof params.cursor === 'string' ? params.cursor : undefined;

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle title="Payments" />
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t}
            href={`/payments?tab=${t}`}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t ? 'bg-primary text-white' : 'border border-border'}`}
          >
            {LABEL[t]}
          </Link>
        ))}
      </div>
      {tab === 'receipts' ? <Receipts cursor={cursor} /> : null}
      {tab === 'refunds' ? <Refunds status="OPEN" tab={tab} cursor={cursor} /> : null}
      {tab === 'to-send' ? <Refunds status="APPROVED" tab={tab} cursor={cursor} /> : null}
      {tab === 'payouts' ? <Payouts /> : null}
      {tab === 'settings' ? <Settings /> : null}
    </div>
  );
}

async function Receipts({ cursor }: { cursor?: string }) {
  const page = await call((api) =>
    api.GET('/v1/admin/payments', {
      params: { query: { status: 'SUBMITTED', cursor, limit: 25 } },
    }),
  );
  if (page.items.length === 0) return <Empty>No receipts are waiting.</Empty>;
  return (
    <div className="flex flex-col gap-4">
      {page.items.map((p) => (
        <Card key={p.id}>
          <div className="flex flex-wrap gap-4">
            {p.proofUrl ? (
              <a href={p.proofUrl} target="_blank" rel="noreferrer">
                {/* Signed, short-lived storage link. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.proofUrl}
                  alt={`Receipt from ${p.user.displayName}`}
                  className="h-40 w-32 rounded-2xl bg-border object-cover"
                />
              </a>
            ) : null}
            <div className="min-w-0 flex-1 text-sm">
              <p className="text-lg font-bold">{rupees(p.amountMinor)}</p>
              <p>Transaction number: {p.reference}</p>
              <p>Event: {p.event?.title}</p>
              <p className="text-muted">
                {p.user.displayName} ({p.user.email}) · {dateTime(p.createdAt)}
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <ConfirmForm
              action={verifyPaymentAction.bind(null, p.id)}
              label="Money received: confirm seat"
              confirm={`Confirm that ${rupees(p.amountMinor)} with number ${p.reference} is in the account?`}
            />
            <ReasonForm
              action={rejectPaymentAction.bind(null, p.id)}
              label="Does not match"
              placeholder="Why? (kept in the audit log)"
              needsReason={false}
              danger
            />
          </div>
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/payments?tab=receipts&cursor=${page.nextCursor}`}
      />
    </div>
  );
}

async function Refunds({
  status,
  tab,
  cursor,
}: {
  status: 'OPEN' | 'APPROVED';
  tab: string;
  cursor?: string;
}) {
  const page = await call((api) =>
    api.GET('/v1/admin/refunds', { params: { query: { status, cursor, limit: 25 } } }),
  );
  if (page.items.length === 0) return <Empty>Nothing here.</Empty>;
  return (
    <div className="flex flex-col gap-4">
      {page.items.map((r) => (
        <Card key={r.id}>
          <div className="text-sm">
            <p className="text-lg font-bold">{rupees(r.amountMinor)}</p>
            <p>Event: {r.event?.title}</p>
            <p>Reason: {r.reason}</p>
            <p>Send to: {r.accountDetails ?? 'not given yet'}</p>
            <p className="text-muted">
              {r.user.displayName} ({r.user.email}) · {dateTime(r.createdAt)}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-4">
            {status === 'OPEN' ? (
              <>
                <ConfirmForm
                  action={refundAction.bind(null, r.id, 'approve')}
                  label="Approve"
                  confirm="Approve this refund?"
                />
                <ConfirmForm
                  action={refundAction.bind(null, r.id, 'reject')}
                  label="Refuse"
                  confirm="Refuse this refund?"
                  danger
                />
              </>
            ) : (
              <ConfirmForm
                action={refundAction.bind(null, r.id, 'paid')}
                label="I have sent the money"
                confirm={`Has ${rupees(r.amountMinor)} really been sent? This cannot be undone.`}
              />
            )}
          </div>
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/payments?tab=${tab}&cursor=${page.nextCursor}`}
      />
    </div>
  );
}

async function Payouts() {
  const due = await call((api) => api.GET('/v1/admin/payouts/due'));
  if (due.items.length === 0) return <Empty>No host is owed money for a finished event.</Empty>;
  return (
    <div className="flex flex-col gap-4">
      {due.items.map((row) => (
        <Card key={row.host.id}>
          <div className="text-sm">
            <p className="text-lg font-bold">{rupees(row.availableMinor)}</p>
            <p>
              {row.host.displayName} ({row.host.email})
            </p>
            <p className="text-muted">
              {row.account
                ? `${row.account.method === 'BANK' ? 'Bank' : 'Wallet'} · ${row.account.accountTitle} · ${row.account.accountNumber}`
                : 'No payout account yet'}
            </p>
          </div>
          {row.account ? (
            <div className="mt-4 max-w-sm">
              <TextActionForm
                action={payOutAction.bind(null, row.host.id)}
                name="reference"
                label="Record as sent"
                placeholder="Transaction number of the transfer"
              />
            </div>
          ) : null}
        </Card>
      ))}
    </div>
  );
}

function Settings() {
  return (
    <Card>
      <p className="mb-3 text-sm text-muted">
        Buyers read this before they send money. Include the account name, number and bank or
        wallet. Every change is recorded in the audit log.
      </p>
      <div className="max-w-md">
        <TextActionForm
          action={paymentInstructionsAction}
          name="instructions"
          label="Save"
          placeholder="Account title, number, bank or wallet"
          multiline
        />
      </div>
    </Card>
  );
}
