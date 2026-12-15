import { ApiError } from '@gatherly/api-client';
import { describe, expect, it, vi } from 'vitest';
import { createRequest } from './request';

const ok = <T>(data: T) => ({ data, response: { status: 200 } as Response });
const fail = (status: number, code: string) => ({
  error: { error: { code, message: code } },
  response: { status } as Response,
});

function setup() {
  const refresh = vi.fn(async () => undefined);
  const onSignedOut = vi.fn();
  return { request: createRequest({ refresh, onSignedOut }), refresh, onSignedOut };
}

describe('request', () => {
  it('returns the data of a successful call', async () => {
    const { request } = setup();
    expect(await request(async () => ok({ a: 1 }))).toEqual({ a: 1 });
  });

  it('refreshes once on an expired token and retries invisibly', async () => {
    const { request, refresh } = setup();
    const call = vi
      .fn()
      .mockResolvedValueOnce(fail(401, 'token_expired'))
      .mockResolvedValueOnce(ok('fine'));
    expect(await request(call)).toBe('fine');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('does not retry forever: a second expiry is reported', async () => {
    const { request, refresh } = setup();
    const call = vi.fn(async () => fail(401, 'token_expired'));
    await expect(request(call)).rejects.toMatchObject({ code: 'token_expired' });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it.each(['session_revoked', 'account_banned', 'account_suspended', 'account_unavailable'])(
    'signs out on %s',
    async (code) => {
      const { request, onSignedOut } = setup();
      await expect(request(async () => fail(401, code))).rejects.toBeInstanceOf(ApiError);
      expect(onSignedOut).toHaveBeenCalledTimes(1);
    },
  );

  it('does NOT sign out for ordinary errors such as a wrong password or validation', async () => {
    const { request, onSignedOut } = setup();
    await expect(request(async () => fail(401, 'invalid_credentials'))).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    await expect(request(async () => fail(400, 'validation_failed'))).rejects.toMatchObject({
      code: 'validation_failed',
    });
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it('surfaces a refresh failure to the caller', async () => {
    const refresh = vi.fn(async () => {
      throw new ApiError(0, 'network_error', 'offline');
    });
    const request = createRequest({ refresh, onSignedOut: vi.fn() });
    await expect(request(async () => fail(401, 'token_expired'))).rejects.toMatchObject({
      code: 'network_error',
    });
  });
});
