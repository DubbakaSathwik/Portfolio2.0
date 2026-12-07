import { afterEach, describe, expect, it, vi } from 'vitest';
import { log } from '@/server/log';

describe('server log error sanitization', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not write exception messages that may contain connection secrets', () => {
    const sink = vi.spyOn(console, 'error').mockImplementation(() => {});
    log.error('database.connect_failed', new Error('mongodb://user:secret@db.example/app?token=secret'));

    const line = String(sink.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({ event: 'database.connect_failed', errName: 'Error' });
    expect(line).not.toMatch(/mongodb|db\.example|secret|token=/i);
  });
});
