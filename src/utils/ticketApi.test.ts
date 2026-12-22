import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveTicket } from './ticketApi';

const payload = { ticketId: 'T-1', mode: 'help', feedback: 'no', initialQuery: 'vpn?' };

afterEach(() => vi.unstubAllGlobals());

describe('saveTicket', () => {
  it('POSTs the payload as JSON to /api/tickets', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    await saveTicket(payload);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/tickets');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(payload);
  });
  it('resolves quietly when the network is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(saveTicket(payload)).resolves.toBeUndefined();
  });
  it('resolves quietly on non-200 responses (400, 500, 503)', async () => {
    for (const status of [400, 500, 503]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }));
      await expect(saveTicket(payload)).resolves.toBeUndefined();
    }
  });
});
