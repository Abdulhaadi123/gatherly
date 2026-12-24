'use server';

import { attempt } from '../api';
import { type FormState, settled, text } from '../form';
import { uploadPicture } from '../upload';

const PAGE = ['/growth'];
const cityOf = (data: FormData) => text(data, 'cityId') || null;

export async function createPromoAction(_prev: FormState, data: FormData): Promise<FormState> {
  const picture = await uploadPicture(data.get('picture'), 'promo');
  if (!picture.ok) return { error: picture.message };
  const result = await attempt((api) =>
    api.POST('/v1/admin/growth/promos', {
      body: {
        title: text(data, 'title'),
        body: text(data, 'body') || undefined,
        link: text(data, 'link') || undefined,
        imageKey: picture.key,
        cityId: cityOf(data),
        startsAt: text(data, 'startsAt') || new Date().toISOString(),
        endsAt: text(data, 'endsAt'),
      },
    }),
  );
  return settled(result, PAGE, 'Added.');
}

export async function switchPromoAction(id: string, isActive: boolean): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/growth/promos/{id}', { params: { path: { id } }, body: { isActive } }),
  );
  return settled(result, PAGE);
}

export async function createCampaignAction(_prev: FormState, data: FormData): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/growth/campaigns', {
      body: {
        name: text(data, 'name'),
        title: text(data, 'title'),
        body: text(data, 'body'),
        route: text(data, 'route') || undefined,
        cityId: cityOf(data),
        scheduledFor: text(data, 'scheduledFor') || undefined,
      },
    }),
  );
  return settled(result, PAGE, 'On its way.');
}

export async function cancelCampaignAction(id: string): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/growth/campaigns/{id}/cancel', { params: { path: { id } } }),
  );
  return settled(result, PAGE, 'Stopped.');
}

export async function supportInstructionsAction(
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const result = await attempt((api) =>
    api.PUT('/v1/admin/growth/support', { body: { instructions: text(data, 'instructions') } }),
  );
  return settled(result, PAGE, 'Saved.');
}

export async function createSponsorAction(_prev: FormState, data: FormData): Promise<FormState> {
  const picture = await uploadPicture(data.get('picture'), 'sponsor');
  if (!picture.ok) return { error: picture.message };
  const result = await attempt((api) =>
    api.POST('/v1/admin/growth/sponsors', {
      body: {
        name: text(data, 'name'),
        link: text(data, 'link') || undefined,
        logoKey: picture.key,
        cityId: cityOf(data),
      },
    }),
  );
  return settled(result, PAGE, 'Added.');
}

export async function switchSponsorAction(id: string, isActive: boolean): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/growth/sponsors/{id}', { params: { path: { id } }, body: { isActive } }),
  );
  return settled(result, PAGE);
}
