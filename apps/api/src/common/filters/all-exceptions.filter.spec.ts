import {
  type ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AllExceptionsFilter, codeForStatus } from './all-exceptions.filter.js';

function run(exception: unknown, requestId?: string) {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const setHeader = vi.fn();
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ headersSent: false, status, setHeader }),
      getRequest: () => ({ id: requestId }),
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);
  return {
    status: status.mock.calls[0]?.[0] as number,
    body: json.mock.calls[0]?.[0],
    headers: Object.fromEntries(setHeader.mock.calls) as Record<string, unknown>,
  };
}

describe('AllExceptionsFilter', () => {
  beforeEach(() => {
    // The filter logs unexpected errors on purpose; keep test output clean.
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('maps HttpException to code + message + request id', () => {
    const { status, body } = run(new NotFoundException('No such event'), 'req-1');
    expect(status).toBe(404);
    expect(body).toEqual({
      error: { code: 'not_found', message: 'No such event', requestId: 'req-1' },
    });
  });

  it.each([
    Object.assign(new Error('Unable to start a transaction in the given time.'), { code: 'P2028' }),
    Object.assign(new Error('Can not reach the database'), { code: 'P1001' }),
    new Error('timeout exceeded when trying to connect'),
  ])('asks to try again when the database has no room: %s', (error) => {
    vi.mocked(Logger.prototype.error).mockClear();
    const warned = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { status, body, headers } = run(error, 'req-2');
    expect(status).toBe(503);
    expect(body.error).toMatchObject({ code: 'busy', requestId: 'req-2' });
    expect(headers['Retry-After']).toBeGreaterThanOrEqual(2);
    expect(warned).toHaveBeenCalledOnce();
    expect(Logger.prototype.error).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('still reports a transaction used after its end as our own fault', () => {
    const { status, body } = run(
      Object.assign(new Error('Transaction already closed: a query on a committed transaction.'), {
        code: 'P2028',
      }),
    );
    expect(status).toBe(500);
    expect(body.error.code).toBe('internal_error');
  });

  it('joins validation message arrays', () => {
    const { body } = run(new BadRequestException(['name too short', 'age missing']));
    expect(body.error.message).toBe('name too short; age missing');
    expect(body.error.code).toBe('bad_request');
  });

  it('lets a domain error choose its own stable code and details', () => {
    const { status, body } = run(
      new ConflictException({
        code: 'event_sold_out',
        message: 'Sold out',
        details: { ticketTypeId: 't1' },
      }),
    );
    expect(status).toBe(409);
    expect(body.error).toEqual({
      code: 'event_sold_out',
      message: 'Sold out',
      details: { ticketTypeId: 't1' },
    });
  });

  it('never leaks the message of an unexpected error', () => {
    const { status, body } = run(new Error('password=hunter2 in SQL'), 'req-2');
    expect(status).toBe(500);
    expect(body.error.code).toBe('internal_error');
    expect(JSON.stringify(body)).not.toContain('hunter2');
    expect(body.error.requestId).toBe('req-2');
  });

  it('does nothing when the response already started', () => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ headersSent: true, status }),
        getRequest: () => ({}),
      }),
    } as unknown as ArgumentsHost;
    new AllExceptionsFilter().catch(new HttpException('x', 400), host);
    expect(status).not.toHaveBeenCalled();
  });
});

describe('codeForStatus', () => {
  it('falls back sensibly for unknown statuses', () => {
    expect(codeForStatus(418)).toBe('bad_request');
    expect(codeForStatus(599)).toBe('internal_error');
  });
});
