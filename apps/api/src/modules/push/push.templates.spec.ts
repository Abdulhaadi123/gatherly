import { describe, expect, it } from 'vitest';
import { categoryOf, pushText } from './push.templates.js';

describe('which switch a notification answers to', () => {
  it.each([
    ['post_comment', 'messages'],
    ['post_reply_anonymous', 'messages'],
    ['plan_comment', 'messages'],
    ['plan_reply', 'messages'],
    ['plan_join_request', 'events'],
    ['plan_request_accepted', 'events'],
    ['friend_plan', 'discovery'],
    ['connection_request', 'connections'],
    ['circle_invite', 'communities'],
    ['event_changed', 'events'],
  ])('%s: %s', (type, category) => expect(categoryOf(type)).toBe(category));

  it('news about the account cannot be switched off', () => {
    expect(categoryOf('account_warning')).toBeNull();
    expect(categoryOf('profile_approved')).toBeNull();
  });
});

describe('the lock screen line', () => {
  it('names the person and the plan, in the language of the reader', () => {
    const data = { person: 'Sara', name: 'Chai' };
    expect(pushText('plan_comment', data, 'en')).toBe('Sara commented on Chai');
    expect(pushText('plan_comment', data, 'ar')).toContain('Sara');
  });

  it('never shows an unfilled blank', () => {
    expect(pushText('plan_comment', {}, 'en')).not.toContain('{');
  });
});
