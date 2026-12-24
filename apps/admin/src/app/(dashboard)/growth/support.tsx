import { CityField, Field, LongField, PictureField } from '@/components/fields';
import { ActionForm, ConfirmForm } from '@/components/forms';
import { Card, Heading } from '@/components/ui';
import {
  createSponsorAction,
  supportInstructionsAction,
  switchSponsorAction,
} from '@/lib/actions/growth';
import { call } from '@/lib/api';

/** The "Help us grow" page of the app: where to send money, and who sponsors the community. */
export async function Support() {
  const { instructions, sponsors } = await call((api) => api.GET('/v1/admin/growth/support'));
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Heading>Where people send money</Heading>
        <p className="mb-3 text-sm text-muted">
          Members see this as it is written here, so check every digit. Leave it empty and the page
          asks for no money.
        </p>
        <ActionForm action={supportInstructionsAction} label="Save" keep>
          <LongField
            label="Bank details"
            name="instructions"
            defaultValue={instructions}
            maxLength={2000}
            rows={5}
          />
        </ActionForm>
      </Card>

      <Card>
        <Heading>New sponsor</Heading>
        <ActionForm action={createSponsorAction} label="Add it">
          <Field label="Name" name="name" required minLength={2} maxLength={80} />
          <PictureField label="Logo" />
          <Field label="Opens (an https:// address)" name="link" maxLength={500} />
          <CityField />
        </ActionForm>
      </Card>

      {sponsors.map((sponsor) => (
        <Card key={sponsor.id}>
          <div className="flex flex-wrap items-center gap-4">
            {sponsor.logoUrl ? (
              // Signed, short-lived storage link.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sponsor.logoUrl}
                alt=""
                className="size-14 rounded-2xl bg-surface-muted object-contain"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="font-bold">{sponsor.name}</p>
              <p className="text-sm text-muted">
                {sponsor.city ?? 'Every city'}
                {sponsor.link ? ` · ${sponsor.link}` : ''}
              </p>
            </div>
            <ConfirmForm
              action={switchSponsorAction.bind(null, sponsor.id, !sponsor.isActive)}
              label={sponsor.isActive ? 'Hide' : 'Show again'}
              confirm={sponsor.isActive ? 'Hide this sponsor?' : 'Show this sponsor?'}
              danger={sponsor.isActive}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}
