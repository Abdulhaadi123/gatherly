/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EMAIL_SWITCHES,
  NOTIFICATION_SWITCHES,
  PRIVACY_SWITCHES,
} from '../features/settings/switches';
import { CIRCLE_CATEGORIES, categoryLabelKey } from '../features/circles/categories';
import { ACTIVITIES, SKILL_MODES } from '../features/plans/logic';
import ar from './locales/ar.json';
import en from './locales/en.json';
import { AUDIENCES, EVENT_CATEGORIES } from '@/features/events/logic';

const SRC = fileURLToPath(new URL('..', import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : [];
  });
}

const has = (locale: object, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      locale,
    ) !== undefined;

/** Keys written literally: t('a.b'), or error/validation keys passed around as strings. */
function literalKeys(): { key: string; file: string }[] {
  const found: { key: string; file: string }[] = [];
  for (const file of sourceFiles(SRC)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\bt\(\s*'([a-zA-Z][\w]*(?:\.[\w]+)+)'/g))
      found.push({ key: m[1]!, file });
    for (const m of text.matchAll(/'((?:errors|validation)\.[a-z_A-Z]+)'/g))
      found.push({ key: m[1]!, file });
  }
  return found;
}

describe('translations used by the screens', () => {
  it('every key written in the code exists in English and Arabic', () => {
    const missing = literalKeys().flatMap(({ key, file }) => [
      ...(has(en, key) ? [] : [`en: ${key}  (${file.replace(SRC, 'src')})`]),
      ...(has(ar, key) ? [] : [`ar: ${key}  (${file.replace(SRC, 'src')})`]),
    ]);
    expect(missing).toEqual([]);
  });

  it('covers the keys built from lists', () => {
    const keys = [
      ...NOTIFICATION_SWITCHES.flatMap((k) => [
        `settings.push.${k}.title`,
        `settings.push.${k}.body`,
      ]),
      ...EMAIL_SWITCHES.flatMap((k) => [`settings.mail.${k}.title`, `settings.mail.${k}.body`]),
      ...PRIVACY_SWITCHES.flatMap((k) => [
        `settings.privacyItems.${k}.title`,
        `settings.privacyItems.${k}.body`,
      ]),
      ...[
        'add_photo',
        'add_bio',
        'add_city',
        'add_birthday',
        'add_learn',
        'add_teach',
        'add_prompt',
        'add_work',
        'add_interests',
      ].map((s) => `profile.steps.${s}`),
      ...['MALE', 'FEMALE', 'OTHER'].map((g) => `edit.genders.${g}`),
      ...['PENDING', 'APPROVED', 'REJECTED'].map((s) => `request.status.${s}`),
      ...[
        'spam',
        'harassment',
        'fake_profile',
        'inappropriate_photos',
        'underage',
        'scam',
        'other',
      ].map((r) => `users.reasons.${r}`),
      ...['friends', 'requests', 'sent'].flatMap((t) => [
        `connections.tabs.${t}`,
        `connections.empty.${t}`,
      ]),
      ...['EMAIL', 'GOOGLE', 'APPLE'].map((p) => `settings.providers.${p}`),
      ...CIRCLE_CATEGORIES.map(categoryLabelKey),
      ...['morning', 'afternoon', 'evening'].map((p) => `home.greeting.${p}`),
      ...['all', 'plans', 'events', 'circles'].map((k) => `search.tabs.${k}`),
      'search.explore',
      ...['coffee', 'boardGames', 'art', 'sports'].map((k) => `search.topics.${k}`),
      ...['all', 'circles', 'events', 'plans', 'people'].flatMap((k) => [
        `saved.tabs.${k}`,
        `saved.empty.${k}`,
      ]),
      ...['plans', 'circlePosts', 'feedPosts'].flatMap((k) => [
        `myContent.tabs.${k}`,
        `myContent.empty.${k}`,
      ]),
      ...['circles', 'liked', 'plans'].flatMap((k) => [
        `activity.tabs.${k}`,
        `activity.empty.${k}`,
      ]),
      ...ACTIVITIES.flatMap((a) => [`plans.activity.${a}`, `plans.suggestion.${a}`]),
      ...SKILL_MODES.map((m) => `plans.mode.${m}`),
      ...[
        'plan_tagged',
        'friend_plan',
        'plan_join_request',
        'plan_request_accepted',
        'plan_tag_accepted',
      ].map((n) => `notifications.types.${n}.title`),
      ...['post_comment', 'post_comment_anonymous', 'post_reply', 'post_reply_anonymous'].map(
        (n) => `notifications.types.${n}.title`,
      ),
      ...['plans', 'events', 'circles', 'thrift'].map((k) => `discover.tabs.${k}`),
      ...['thrift'].flatMap((k) => [`discover.soon.${k}.title`, `discover.soon.${k}.body`]),
      ...EVENT_CATEGORIES.map((k) => `events.category.${k}`),
      ...AUDIENCES.map((k) => `events.audience.${k}`),
      ...['PUBLISHED', 'CANCELLED', 'ENDED'].map((k) => `events.status.${k}`),
      ...[
        'none',
        'host',
        'cohost',
        'requested',
        'payment_pending',
        'confirmed',
        'declined',
        'cancelled',
        'refunded',
        'attended',
      ].map((k) => `events.my.${k}`),
      ...['all', 'going', 'past'].flatMap((k) => [`events.view.${k}`, `events.empty.${k}`]),
      ...['going', 'hosting', 'past'].flatMap((k) => [
        `events.ticketTabs.${k}`,
        `events.ticketEmpty.${k}`,
      ]),
      ...['requested', 'payment_pending', 'confirmed'].map((k) => `events.guestTabs.${k}`),
      ...['BANK', 'WALLET'].map((k) => `events.payoutAccount.method.${k}`),
      ...['all', 'plans', 'events'].map((k) => `events.ticketKinds.${k}`),
      ...['photo', 'camera', 'poll'].map((k) => `chat.attachments.${k}`),
      ...['admin', 'host'].map((k) => `chat.role.${k}`),
      ...['people', 'circles', 'events'].flatMap((k) => [
        `chat.tabs.${k}`,
        `chat.empty.${k}.title`,
        `chat.empty.${k}.body`,
        `chat.empty.${k}.action`,
      ]),
      ...['TEXT', 'IMAGE', 'VOICE', 'POLL', 'GIF', 'GAME', 'SYSTEM'].map(
        (k) => `chat.preview.${k}`,
      ),
      ...['group_created', 'renamed', 'member_added', 'member_removed', 'member_left'].map(
        (k) => `chat.system.${k}`,
      ),
      ...['today', 'yesterday'].map((k) => `chat.day.${k}`),
      ...['blocked', 'not_connected', 'closed'].map((k) => `chat.closed.${k}`),
      ...['direct', 'circle', 'event', 'plan'].map((k) => `chat.open.${k}`),
      ...['direct', 'group', 'circle', 'event', 'plan'].map((k) => `chat.kind.${k}`),
      ...['8', '168', '8760'].map((k) => `chat.muteHours.${k}`),
      'chat.group.nameRequired',
      'chat.group.peopleRequired',
      'chat.poll.question',
      'notifications.types.chat_group_added.title',
      ...['basics', 'when', 'rules'].flatMap((k) => [
        `events.create.steps.${k}.title`,
        `events.create.steps.${k}.subtitle`,
      ]),
      ...[
        'coverRequired',
        'titleRequired',
        'descriptionRequired',
        'categoryRequired',
        'timeRequired',
        'timePast',
        'areaRequired',
        'venueRequired',
        'capacityInvalid',
        'ticketName',
        'ticketPrice',
        'conductRequired',
      ].map((k) => `events.create.${k}`),
      ...['referenceRequired', 'proofRequired'].map((k) => `events.payment.${k}`),
      'events.refund.required',
      'events.payoutAccount.invalid',
      ...[
        'event_cohost_invite',
        'event_changed',
        'event_cancelled',
        'event_join_request',
        'event_approved_pay',
        'event_confirmed',
        'event_payment_rejected',
        'event_refund_approved',
        'event_refund_rejected',
        'event_refund_sent',
        'event_invite',
      ].map((n) => `notifications.types.${n}.title`),
      ...['plan', 'event', 'circle', 'post', 'sell'].flatMap((k) => [
        `createMenu.${k}.title`,
        `createMenu.${k}.body`,
      ]),
      ...['main', 'posts', 'events', 'voice', 'about'].map((k) => `circles.tabs.${k}`),
      ...['circle', 'plan', 'post', 'event', 'chat', 'connection', 'account'].map(
        (k) => `notifications.tags.${k}`,
      ),
      ...['upcoming', 'past'].flatMap((k) => [`circles.events.${k}`, `circles.events.${k}Empty`]),
      ...['plans', 'circles'].map((k) => `search.within.${k}`),
      ...ACTIVITIES.flatMap((k) =>
        k === 'custom' ? [`plans.about.${k}`] : [`plans.about.${k}`, `plans.titlePrefill.${k}`],
      ),
      ...['activity', 'skill', 'details', 'preview'].flatMap((k) => [
        `plans.create.${k}Title`,
        `plans.create.${k}Subtitle`,
      ]),
      ...['name', 'category', 'cover'].flatMap((k) => [
        `circles.create.${k}Title`,
        `circles.create.${k}Subtitle`,
      ]),
      ...['basics', 'category', 'finish'].map((k) => `circles.create.progress.${k}`),
      ...['events', 'circles', 'people', 'photos'].map((k) => `activity.stats.${k}`),
      ...['plans', 'events', 'circlePosts', 'feedPosts'].flatMap((k) => [
        `myContent.tabs.${k}`,
        `myContent.about.${k}`,
      ]),
      ...['posts', 'events', 'voice'].flatMap((k) => [
        `circles.soon.${k}.title`,
        `circles.soon.${k}.body`,
      ]),
      ...['PENDING', 'REJECTED'].map(() => 'circles.pendingBanner'),
      ...[
        'circle_join_request',
        'circle_request_accepted',
        'circle_request_declined',
        'circle_invite',
        'circle_approved',
        'circle_rejected',
      ].map((n) => `notifications.types.${n}.title`),
      ...[
        'profile_approved',
        'profile_changes_requested',
        'connection_request',
        'connection_accepted',
        'change_request_approved',
        'change_request_rejected',
      ].map((n) => `notifications.types.${n}.title`),
    ];
    const missing = keys.flatMap((k) => [
      ...(has(en, k) ? [] : [`en: ${k}`]),
      ...(has(ar, k) ? [] : [`ar: ${k}`]),
    ]);
    expect(missing).toEqual([]);
  });
});
