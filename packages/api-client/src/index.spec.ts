import { ApiError, createApiClient, isApiErrorBody, unwrap } from './index';

describe('isApiErrorBody', () => {
  it('accepts the API error envelope and rejects look-alikes', () => {
    expect(isApiErrorBody({ error: { code: 'not_found', message: 'x' } })).toBe(true);
    expect(isApiErrorBody({ error: { code: 1, message: 'x' } })).toBe(false);
    expect(isApiErrorBody({ message: 'x' })).toBe(false);
    expect(isApiErrorBody(null)).toBe(false);
    expect(isApiErrorBody('boom')).toBe(false);
  });
});

describe('unwrap', () => {
  const response = (status: number) => ({ status }) as Response;

  it('returns data on success', () => {
    expect(unwrap({ data: { ok: true }, response: response(200) })).toEqual({ ok: true });
  });

  it('treats an empty success (204 No Content) as success', () => {
    expect(unwrap({ response: { status: 204, ok: true } as Response })).toBeUndefined();
  });

  it('throws ApiError carrying the code and request id', () => {
    const error = { error: { code: 'event_sold_out', message: 'Sold out', requestId: 'r-1' } };
    try {
      unwrap({ error, response: response(409) });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect(e).toMatchObject({ status: 409, code: 'event_sold_out', requestId: 'r-1' });
    }
  });

  it('says how long a busy server wants to be left alone', () => {
    const error = { error: { code: 'busy', message: 'Busy' } };
    const busy = new Response(null, { status: 503, headers: { 'Retry-After': '4' } });
    expect(() => unwrap({ error, response: busy })).toThrow(
      expect.objectContaining({ code: 'busy', retryAfter: 4 }),
    );
  });

  it('labels a failure with no body', () => {
    expect(() => unwrap({ error: 'oops', response: response(502) })).toThrowError(ApiError);
    try {
      unwrap({ error: undefined, response: response(0) });
    } catch (e) {
      expect(e).toMatchObject({ code: 'network_error' });
    }
  });
});

describe('createApiClient', () => {
  const failing = (error: unknown) =>
    createApiClient({ baseUrl: 'http://api.test', fetch: () => Promise.reject(error) });

  it('names a dropped connection', async () => {
    const call = failing(new TypeError('Network request failed')).GET('/v1/cities');
    await expect(call).rejects.toBeInstanceOf(ApiError);
    await expect(call).rejects.toMatchObject({ status: 0, code: 'network_error' });
  });

  it('leaves a request the app itself gave up on as it is', async () => {
    const stopped = new DOMException('Aborted', 'AbortError');
    await expect(failing(stopped).GET('/v1/cities')).rejects.toBe(stopped);
  });

  it('adds the bearer token and language to every request', async () => {
    const seen: Request[] = [];
    const client = createApiClient({
      baseUrl: 'http://api.test',
      getAccessToken: () => 'tok-123',
      getLanguage: () => 'ar',
      fetch: async (req: Request) => {
        seen.push(req);
        return new Response(JSON.stringify({ name: 'x' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });

    await client.GET('/v1/meta/app-config');

    expect(seen[0]?.url).toBe('http://api.test/v1/meta/app-config');
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer tok-123');
    expect(seen[0]?.headers.get('accept-language')).toBe('ar');
  });

  it('sends no Authorization header while logged out', async () => {
    let seen: Request | undefined;
    const client = createApiClient({
      baseUrl: 'http://api.test',
      getAccessToken: () => null,
      fetch: async (req: Request) => {
        seen = req;
        return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    await client.GET('/v1/meta/app-config');
    expect(seen?.headers.has('authorization')).toBe(false);
  });
});
