import { CityField, Field, LongField } from '@/components/fields';
import { ActionForm, ConfirmForm } from '@/components/forms';
import { Badge, Card, Empty, Heading, NextPage, dateTime } from '@/components/ui';
import { cancelCampaignAction, createCampaignAction } from '@/lib/actions/growth';
import { call } from '@/lib/api';

/** Notifications to a whole city or to everybody; the weekly recaps are in the same list. */
export async function Campaigns({ cursor }: { cursor?: string }) {
  const page = await call((api) =>
    api.GET('/v1/admin/growth/campaigns', { params: { query: { cursor, limit: 25 } } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Heading>New notification</Heading>
        <p className="mb-3 text-sm text-muted">
          It goes to every member of the city who has news switched on. It cannot be taken back once
          it reached somebody, so read it twice.
        </p>
        <ActionForm
          action={createCampaignAction}
          label="Send"
          confirm="Send this notification to everybody you chose?"
        >
          <Field
            label="Name (only admins see it)"
            name="name"
            required
            minLength={3}
            maxLength={80}
          />
          <Field label="Title" name="title" required minLength={3} maxLength={60} />
          <LongField label="Text" name="body" required minLength={3} maxLength={200} rows={2} />
          <Field label="Opens (a screen such as /events)" name="route" maxLength={500} />
          <CityField />
          <Field label="When (empty: now)" name="scheduledFor" type="datetime-local" />
        </ActionForm>
      </Card>

      {page.items.length === 0 ? <Empty>Nothing has been sent yet.</Empty> : null}
      {page.items.map((campaign) => (
        <Card key={campaign.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">{campaign.name}</p>
            <Badge value={campaign.status} />
          </div>
          {campaign.title ? (
            <p className="mt-1 text-sm">
              <strong>{campaign.title}</strong> {campaign.body}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted">
            {campaign.type === 'weekly_recap' ? 'Weekly recap · ' : ''}
            {campaign.city ?? 'Every city'} · {dateTime(campaign.scheduledFor)} ·{' '}
            {campaign.sentCount.toLocaleString('en-GB')} reached
            {campaign.route ? ` · opens ${campaign.route}` : ''}
          </p>
          {campaign.status === 'SCHEDULED' || campaign.status === 'SENDING' ? (
            <div className="mt-3">
              <ConfirmForm
                action={cancelCampaignAction.bind(null, campaign.id)}
                label="Stop it"
                confirm="Stop this one? Those who already got it keep it."
                danger
              />
            </div>
          ) : null}
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/growth?tab=campaigns&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
