import { CityField, Field, LongField, PictureField } from '@/components/fields';
import { ActionForm, ConfirmForm } from '@/components/forms';
import { Card, Empty, Heading, NextPage, dateTime } from '@/components/ui';
import { createPromoAction, switchPromoAction } from '@/lib/actions/growth';
import { call } from '@/lib/api';

/** Offers in the app's Promos list. */
export async function Promos({ cursor }: { cursor?: string }) {
  const page = await call((api) =>
    api.GET('/v1/admin/growth/promos', { params: { query: { cursor, limit: 25 } } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Heading>New promo</Heading>
        <ActionForm action={createPromoAction} label="Add it">
          <Field label="Title" name="title" required minLength={3} maxLength={80} />
          <LongField label="What it is about" name="body" maxLength={500} />
          <PictureField label="Picture (shown whole, not cropped)" />
          <Field
            label="Opens (a screen such as /events, or an https:// address)"
            name="link"
            maxLength={500}
          />
          <CityField />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Begins (empty: now)" name="startsAt" type="datetime-local" />
            <Field label="Ends" name="endsAt" type="datetime-local" required />
          </div>
        </ActionForm>
      </Card>

      {page.items.length === 0 ? <Empty>No promos yet.</Empty> : null}
      {page.items.map((promo) => (
        <Card key={promo.id}>
          <div className="flex flex-wrap gap-4">
            {promo.imageUrl ? (
              // Signed, short-lived storage link.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={promo.imageUrl}
                alt=""
                className="h-28 w-40 rounded-2xl bg-surface-muted object-contain"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold">{promo.title}</p>
              {promo.body ? <p className="mt-1 text-sm">{promo.body}</p> : null}
              <p className="mt-1 text-sm text-muted">
                {promo.city ?? 'Every city'} · {dateTime(promo.startsAt)} to{' '}
                {dateTime(promo.endsAt)}
                {promo.link ? ` · opens ${promo.link}` : ''}
              </p>
            </div>
            <ConfirmForm
              action={switchPromoAction.bind(null, promo.id, !promo.isActive)}
              label={promo.isActive ? 'Hide' : 'Show again'}
              confirm={promo.isActive ? 'Hide this promo from everybody?' : 'Show this promo?'}
              danger={promo.isActive}
            />
          </div>
        </Card>
      ))}
      <NextPage
        show={page.nextCursor !== null}
        href={`/growth?tab=promos&cursor=${page.nextCursor}`}
      />
    </div>
  );
}
