import { describe, expect, it, vi } from 'vitest';

// The query hooks import React Native modules; only the pure route check is under test here.
vi.mock('@/lib/api', () => ({ api: {}, request: vi.fn() }));
vi.mock('@/lib/paging', () => ({ pagedQuery: vi.fn() }));
vi.mock('@tanstack/react-query', () => ({}));

const { routeFromNotification, tagOfNotification } = await import('./queries');

describe('routeFromNotification', () => {
  it('follows the routes the app knows', () => {
    expect(routeFromNotification({ route: '/home' })).toBe('/home');
    expect(routeFromNotification({ route: '/connections/requests' })).toBe('/connections/requests');
    expect(routeFromNotification({ route: '/users/0190c0de-0000-7000-8000-000000000001' })).toBe(
      '/users/0190c0de-0000-7000-8000-000000000001',
    );
    expect(routeFromNotification({ route: '/circles/0190c0de-0000-7000-8000-000000000001' })).toBe(
      '/circles/0190c0de-0000-7000-8000-000000000001',
    );
    expect(routeFromNotification({ route: '/circles/mine' })).toBe('/circles/mine');
    expect(routeFromNotification({ route: '/posts/0190c0de-0000-7000-8000-000000000001' })).toBe(
      '/posts/0190c0de-0000-7000-8000-000000000001',
    );
    expect(routeFromNotification({ route: '/plans/0190c0de-0000-7000-8000-000000000001' })).toBe(
      '/plans/0190c0de-0000-7000-8000-000000000001',
    );
  });

  it('ignores anything else, so a bad value can never navigate somewhere odd', () => {
    for (const bad of [
      'https://evil.example',
      '/../etc',
      '/users/abc',
      '//evil',
      'javascript:alert(1)',
      42,
      null,
      undefined,
    ]) {
      expect(routeFromNotification({ route: bad })).toBeNull();
    }
    expect(routeFromNotification(null)).toBeNull();
    expect(routeFromNotification({})).toBeNull();
  });
});

describe('the label on a notification', () => {
  it('says what it is about', () => {
    expect(tagOfNotification('circle_approved')).toBe('circle');
    expect(tagOfNotification('friend_plan')).toBe('plan');
    expect(tagOfNotification('plan_join_request')).toBe('plan');
    expect(tagOfNotification('post_comment')).toBe('post');
    expect(tagOfNotification('connection_request')).toBe('connection');
    expect(tagOfNotification('profile_approved')).toBe('account');
    expect(tagOfNotification('something_new')).toBe('account');
  });
});
