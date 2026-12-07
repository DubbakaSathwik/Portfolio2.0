import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  httpRequest: vi.fn(),
  httpsRequest: vi.fn(),
}));

vi.mock('node:dns/promises', () => ({ lookup: mocks.lookup }));
vi.mock('node:http', () => ({ request: mocks.httpRequest }));
vi.mock('node:https', () => ({ request: mocks.httpsRequest }));

import { checkLink } from '@/server/services/links';

function mockResponse(statusCode: number, location?: string) {
  const req = { setTimeout: vi.fn(), once: vi.fn(), end: vi.fn() };
  const res = { statusCode, headers: location ? { location } : {}, destroy: vi.fn() };
  mocks.httpRequest.mockImplementation((_url, _options, onResponse) => {
    onResponse(res);
    return req;
  });
  mocks.httpsRequest.mockImplementation((_url, _options, onResponse) => {
    onResponse(res);
    return req;
  });
  return { req, res };
}

describe('link checker outbound address pinning', () => {
  afterEach(() => vi.clearAllMocks());

  it('connects through the public address that was validated, rather than resolving again', async () => {
    mocks.lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const { req, res } = mockResponse(200);

    const result = await checkLink('https://example.com/path');

    expect(result).toMatchObject({ ok: true, status: 200 });
    expect(mocks.lookup).toHaveBeenCalledWith('example.com', { all: true, verbatim: true });
    const options = mocks.httpsRequest.mock.calls[0]?.[1] as {
      headers: { host: string };
      lookup: (host: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => void;
    };
    expect(options.headers.host).toBe('example.com');
    const lookupResult: unknown[][] = [];
    options.lookup('example.com', {}, (...args) => lookupResult.push(args));
    options.lookup('example.com', { all: true }, (...args) => lookupResult.push(args));
    expect(lookupResult).toEqual([
      [null, '93.184.216.34', 4],
      [null, [{ address: '93.184.216.34', family: 4 }]],
    ]);
    expect(req.setTimeout).toHaveBeenCalledWith(8_000, expect.any(Function));
    expect(res.destroy).toHaveBeenCalledOnce();
  });

  it('rejects a DNS answer containing any private address before opening a connection', async () => {
    mocks.lookup.mockResolvedValue([
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ]);

    const result = await checkLink('https://rebinding.example/path');

    expect(result).toMatchObject({ ok: false, status: null, note: 'Host not allowed or not found' });
    expect(mocks.httpRequest).not.toHaveBeenCalled();
    expect(mocks.httpsRequest).not.toHaveBeenCalled();
  });

  it('rechecks redirect targets before any follow-up request', async () => {
    mocks.lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    mockResponse(302, 'http://127.0.0.1/admin');

    const result = await checkLink('https://example.com/start');

    expect(result).toMatchObject({ ok: false, status: null, note: 'Host not allowed or not found' });
    expect(mocks.httpsRequest).toHaveBeenCalledOnce();
    expect(mocks.httpRequest).not.toHaveBeenCalled();
  });
});
