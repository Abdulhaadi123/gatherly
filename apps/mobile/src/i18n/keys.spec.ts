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
import { COMPLIMENTS } from '@/features/compliments/kinds';
import { CIRCLE_CATEGORIES, categoryLabelKey } from '../features/circles/categories';
import { DUELS, GROUP_GAMES } from '../features/games/catalog';
import { ACTIVITIES, SKILL_MODES } from '../features/plans/logic';
import { CHAT_THEMES } from '@/theme/bubbles';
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
  // Reads every source file, which takes a while on a busy computer.
  it('every key written in the code exists in English and Arabic', () => {
    const missing = literalKeys().flatMap(({ key, file }) => [
      ...(has(en, key) ? [] : [`en: ${key}  (${file.replace(SRC, 'src')})`]),
      ...(has(ar, key) ? [] : [`ar: ${key}  (${file.replace(SRC, 'src')})`]),
    ]);
    expect(missing).toEqual([]);
  }, 30_000);

  it('covers the keys built from lists', () => {
    const keys = [
      ...CHAT_THEMES.map((k) => `chat.theme.names.${k}`),
      ...['messages', 'voice'].map((k) => `chat.loungeTabs.${k}`),
      ...['in', 'who'].map((k) => `chat.openers.${k}`),
      ...['main', 'posts', 'events', 'voice', 'about'].map((k) => `circles.tabs.${k}`),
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
        `myContent.titles.${k}`,
        `myContent.lead.${k}`,
        `myContent.empty.${k}`,
        `myContent.emptyBody.${k}`,
      ]),
      ...['post', 'picture', 'video', 'poll'].map((k) => `myContent.kind.${k}`),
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
        'plan_comment',
        'plan_reply',
      ].map((n) => `notifications.types.${n}.title`),
      ...['post_comment', 'post_comment_anonymous', 'post_reply', 'post_reply_anonymous'].map(
        (n) => `notifications.types.${n}.title`,
      ),
      ...['plans', 'events', 'circles', 'thrift'].map((k) => `discover.tabs.${k}`),
      ...['PENDING', 'APPROVED', 'SOLD', 'REJECTED', 'REMOVED'].map((k) => `thrift.status.${k}`),
      ...['sold', 'remove'].flatMap((k) => [
        `thrift.confirm.${k}.title`,
        `thrift.confirm.${k}.body`,
      ]),
      ...COMPLIMENTS.map(({ kind }) => `compliments.kinds.${kind}`),
      ...['circle', 'event'].map((k) => `home.friendActivity.${k}`),
      ...[
        'newMembers',
        'events',
        'guests',
        'posts',
        'plans',
        'games',
        'connections',
        'gamesWon',
        'messages',
      ].map((k) => `recap.numbers.${k}`),
      ...['incoming', 'outgoing', 'ENDED', 'MISSED', 'DECLINED'].map((k) => `calls.state.${k}`),
      ...EVENT_CATEGORIES.map((k) => `events.category.${k}`),
      ...AUDIENCES.map((k) => `events.audience.${k}`),
      ...['terms', 'privacyPolicy', 'guidelines'].map((k) => `settings.${k}`),
      ...[...DUELS, ...GROUP_GAMES].flatMap((k) => [
        `games.names.${k}`,
        `games.taglines.${k}`,
        `games.goals.${k}`,
      ]),
      ...GROUP_GAMES.map((k) => `chat.system.game_started_${k}`),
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
      ...['0', '1', '2', '3', '4', '5'].map((k) => `photos.ideas.${k}`),
      ...['teach', 'learn'].flatMap((k) => [`edit.${k}Title`, `edit.${k}Help`]),
      ...['all', 'plans', 'events'].map((k) => `events.ticketKinds.${k}`),
      ...['plan', 'starter', 'game', 'camera', 'photo', 'video', 'gif', 'poll'].map(
        (k) => `chat.attachments.${k}`,
      ),
      ...['people', 'circles', 'events'].flatMap((k) => [
        `chat.tabs.${k}`,
        `chat.empty.${k}.title`,
        `chat.empty.${k}.body`,
        `chat.empty.${k}.action`,
      ]),
      ...[
        'TEXT',
        'IMAGE',
        'VIDEO',
        'VOICE',
        'POLL',
        'GIF',
        'GAME',
        'SYSTEM',
        'system',
        'call',
        'missed',
      ].map((k) => `chat.preview.${k}`),
      ...[
        'group_created',
        'renamed',
        'member_added',
        'member_removed',
        'member_left',
        'call_ended',
        'call_missed',
        'call_unanswered',
        'call_declined',
        ...['coffee', 'walk', 'games', 'food', 'sport', 'study'].map((k) => `small_group_${k}`),
      ].map((k) => `chat.system.${k}`),
      ...['today', 'yesterday'].map((k) => `chat.day.${k}`),
      ...['blocked', 'not_connected', 'closed'].map((k) => `chat.closed.${k}`),
      ...['direct', 'event', 'plan'].map((k) => `chat.open.${k}`),
      ...['direct', 'event', 'plan'].map((k) => `chat.kind.${k}`),
      ...['8', '168', '8760'].map((k) => `chat.muteHours.${k}`),
      'chat.poll.question',
      'notifications.types.chat_group_added.title',
      ...[
        'coverRequired',
        'titleRequired',
        'categoryRequired',
        'timeRequired',
        'timePast',
        'endRequired',
        'endBeforeStart',
        'tooLong',
        'areaRequired',
        'venueRequired',
        'cutoffInvalid',
        'capacityInvalid',
        'ticketName',
        'ticketPrice',
        'conductRequired',
        'payoutNeeded',
      ].map((k) => `events.create.${k}`),
      ...['respect', 'activity', 'safety'].map((k) => `events.rules.${k}`),
      ...['0', '1', '2', '3', '4', '5'].map((k) => `photos.ideas.${k}`),
      ...['teach', 'learn'].flatMap((k) => [`edit.${k}Title`, `edit.${k}Help`]),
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
      ...['posts', 'events', 'voice', 'about'].map((k) => `circles.tabs.${k}`),
      ...['circle', 'plan', 'post', 'event', 'chat', 'thrift', 'news', 'connection', 'account'].map(
        (k) => `notifications.tags.${k}`,
      ),
      ...[
        'chat_small_group',
        'event_compliment',
        'listing_approved',
        'listing_rejected',
        'weekly_recap',
      ].map((n) => `notifications.types.${n}.title`),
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
      ...['member', 'admin', 'owner'].map((k) => `activity.role.${k}`),
      ...['plans', 'events', 'circlePosts', 'feedPosts'].flatMap((k) => [
        `myContent.tabs.${k}`,
        `myContent.about.${k}`,
      ]),
      ...['PENDING', 'REJECTED'].map(() => 'circles.pendingBanner'),
      ...[
        'circle_join_request',
        'circle_request_accepted',
        'circle_request_declined',
        'circle_invite',
        'circle_admin',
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
        'photo_verified',
        'badge_social_starter',
        'photo_verification_rejected',
        'account_warning',
        'account_muted',
      ].map((n) => `notifications.types.${n}.title`),
      ...[
        'moderator',
        'community_admin',
        'ranking',
        'verified_host',
        'top_rated_host',
        'founding_member',
        'social_starter',
      ].map((b) => `badges.${b}`),
      ...['missing', 'earned'].map((k) => `plans.progress.${k}`),
      ...['none', 'checking', 'pending', 'approved', 'rejected'].map((s) => `faceCheck.${s}`),
      ...['NO_FACE', 'MANY_FACES', 'MOVES_MISSED'].map((p) => `faceCheck.problems.${p}`),
      ...['front', 'left', 'right'].map((m) => `faceCheck.moves.${m}`),
      ...[1, 2, 3, 4, 5].map((n) => `trust.levels.${n}`),
    ];
    const missing = keys.flatMap((k) => [
      ...(has(en, k) ? [] : [`en: ${k}`]),
      ...(has(ar, k) ? [] : [`ar: ${k}`]),
    ]);
    expect(missing).toEqual([]);
  });
});
