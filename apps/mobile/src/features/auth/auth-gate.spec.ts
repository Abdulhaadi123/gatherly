import { describe, expect, it } from 'vitest';
import { areaFor } from './auth-gate';

const user = (status: string, onboardingCompleted = true) => ({
  id: 'u',
  displayName: 'A',
  email: 'a@x.com',
  status,
  emailVerified: true,
  onboardingCompleted,
  language: 'en',
});

describe('areaFor', () => {
  it('holds the splash screen while loading', () => {
    expect(areaFor({ status: 'loading', user: null })).toBe('splash');
  });

  it('sends signed-out people to the welcome flow', () => {
    expect(areaFor({ status: 'signed_out', user: null })).toBe('auth');
  });

  it('lets approved people in', () => {
    expect(areaFor({ status: 'signed_in', user: user('ACTIVE') })).toBe('app');
  });

  it('keeps people whose profile was sent for review in the waiting room', () => {
    expect(areaFor({ status: 'signed_in', user: user('PENDING_APPROVAL') })).toBe('pending');
  });

  it('sends new accounts through the sign-up steps before they wait', () => {
    expect(areaFor({ status: 'signed_in', user: user('PENDING_APPROVAL', false) })).toBe(
      'onboarding',
    );
  });

  it('does not show the sign-up steps to people who are already approved', () => {
    // Accounts approved before the steps existed have no completion record on the phone yet.
    expect(areaFor({ status: 'signed_in', user: user('ACTIVE', false) })).toBe('app');
  });

  it('waits (splash) when signed in but the profile has not been fetched yet, instead of guessing', () => {
    expect(areaFor({ status: 'signed_in', user: null })).toBe('splash');
  });

  it('never lets suspended or banned people into the app', () => {
    expect(areaFor({ status: 'signed_in', user: user('SUSPENDED') })).not.toBe('app');
    expect(areaFor({ status: 'signed_in', user: user('BANNED') })).not.toBe('app');
  });
});
