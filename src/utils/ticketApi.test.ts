import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveTicket } from './ticketApi';

const payload = { ticketId: 'T-1', mode: 'help', feedback: 'no', initialQuery: 'vpn?' };

afterEach(() => vi.unstubAllGlobals());

describe('saveTicket', () => {
  it('POSTs the payload as JSON to /api/tickets', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);
    await expect(saveTicket(payload)).resolves.toBe('saved');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/tickets');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(payload);
  });
  it('is local when the network is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(saveTicket(payload)).resolves.toBe('local');
  });
  it('is local when no DB is configured (200) or on errors (400, 500, 503)', async () => {
    for (const status of [200, 400, 500, 503]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status === 200, status }));
      await expect(saveTicket(payload)).resolves.toBe('local');
    }
  });
});
