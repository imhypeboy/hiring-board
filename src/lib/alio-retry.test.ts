import { describe, expect, it, vi } from 'vitest';
import { fetchAlioResponse } from './alio-retry';

const url = new URL('https://example.test/alio');
const timeout = () => Object.assign(new TypeError('fetch failed'), { cause: new Error('UND_ERR_CONNECT_TIMEOUT') });
const setup = () => ({
  fetcher: vi.fn<typeof fetch>(),
  wait: vi.fn(async (_ms: number) => {}),
  warn: vi.fn(),
});
const ok = () => new Response('{"resultCode":200}', { status: 200 });

describe('ALIO transport resilience', () => {
  it('recovers from three consecutive connect timeouts (previous limit)', async () => {
    const opts = setup();
    opts.fetcher.mockRejectedValueOnce(timeout()).mockRejectedValueOnce(timeout()).mockRejectedValueOnce(timeout()).mockResolvedValueOnce(ok());
    expect(await fetchAlioResponse(url, opts)).toMatchObject({ ok: true, status: 200 });
    expect(opts.fetcher).toHaveBeenCalledTimes(4);
    expect(opts.wait.mock.calls.flat()).toEqual([5000, 15000, 45000]);
    expect(opts.warn).toHaveBeenCalledWith(expect.stringContaining('UND_ERR_CONNECT_TIMEOUT'), 1, 5, 5000);
  });

  it('fails visibly after five attempts without any successful response', async () => {
    const opts = setup();
    opts.fetcher.mockRejectedValue(timeout());
    await expect(fetchAlioResponse(url, opts)).rejects.toThrow(/network error after 5 tries.*UND_ERR_CONNECT_TIMEOUT/);
    expect(opts.fetcher).toHaveBeenCalledTimes(5);
    expect(opts.wait.mock.calls.flat()).toEqual([5000, 15000, 45000, 90000]);
  });

  it.each([400, 401, 403, 404])('does not retry permanent HTTP %s', async (status) => {
    const opts = setup();
    opts.fetcher.mockResolvedValueOnce(new Response('error', { status }));
    expect(await fetchAlioResponse(url, opts)).toEqual({ status, ok: false, text: 'error' });
    expect(opts.fetcher).toHaveBeenCalledTimes(1);
    expect(opts.wait).not.toHaveBeenCalled();
  });

  it('respects Retry-After for 429 and retries 503', async () => {
    const opts = setup();
    opts.fetcher.mockResolvedValueOnce(new Response('busy', { status: 429, headers: { 'retry-after': '30' } }))
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(ok());
    expect((await fetchAlioResponse(url, opts)).ok).toBe(true);
    expect(opts.wait.mock.calls.flat()).toEqual([30000, 15000]);
  });

  it('does not retry before a Retry-After longer than the allowed delay', async () => {
    const opts = setup();
    opts.fetcher.mockResolvedValueOnce(new Response('busy', { status: 429, headers: { 'retry-after': '600' } }));
    expect((await fetchAlioResponse(url, opts)).status).toBe(429);
    expect(opts.wait).not.toHaveBeenCalled();
  });

  it('accepts an HTTP-date Retry-After', async () => {
    const opts = setup();
    const now = Date.parse('2026-12-25T00:00:00Z');
    opts.fetcher.mockResolvedValueOnce(new Response('busy', { status: 503, headers: { 'retry-after': new Date(now + 60000).toUTCString() } }))
      .mockResolvedValueOnce(ok());
    await fetchAlioResponse(url, { ...opts, now: () => now });
    expect(opts.wait.mock.calls.flat()).toEqual([60000]);
  });

  it('retries a failed body read after headers were received', async () => {
    const opts = setup();
    const broken = new Response('partial');
    vi.spyOn(broken, 'text').mockRejectedValueOnce(new Error('body timeout'));
    opts.fetcher.mockResolvedValueOnce(broken).mockResolvedValueOnce(ok());
    expect((await fetchAlioResponse(url, opts)).ok).toBe(true);
    expect(opts.fetcher).toHaveBeenCalledTimes(2);
  });

  it('returns the last non-success status after exhausting HTTP retries', async () => {
    const opts = setup();
    opts.fetcher.mockImplementation(async () => new Response('unavailable', { status: 503 }));
    expect(await fetchAlioResponse(url, opts)).toEqual({ status: 503, ok: false, text: 'unavailable' });
    expect(opts.fetcher).toHaveBeenCalledTimes(5);
  });
});
