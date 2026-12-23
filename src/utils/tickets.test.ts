import { beforeEach, describe, expect, it } from 'vitest';
import { addTicket, loadTickets, MAX_TICKETS, removeTicket, setTicketStorage, TICKETS_KEY, type Ticket } from './tickets';

const t = (id: string, storage: Ticket['storage'] = 'saved'): Ticket =>
  ({ id, mode: 'employee-help', summary: 'vpn?', feedback: 'no', createdAt: '2026-01-01T00:00:00Z', storage });

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v)
  } as Storage;
});

describe('tickets', () => {
  it('adds newest first and caps the list', () => {
    let list: Ticket[] = [];
    for (let i = 0; i < MAX_TICKETS + 5; i++) list = addTicket(list, t(`T${i}`));
    expect(list).toHaveLength(MAX_TICKETS);
    expect(list[0].id).toBe(`T${MAX_TICKETS + 4}`);
  });
  it('updates storage status and removes by id', () => {
    const list = [t('A', 'pending'), t('B')];
    expect(setTicketStorage(list, 'A', 'local')[0].storage).toBe('local');
    expect(removeTicket(list, 'B').map((x) => x.id)).toEqual(['A']);
  });
  it('load tolerates corrupt data and downgrades stale pending tickets', () => {
    mem.set(TICKETS_KEY, '{nope');
    expect(loadTickets()).toEqual([]);
    mem.set(TICKETS_KEY, JSON.stringify([t('A', 'pending'), { id: 5 }, t('B')]));
    expect(loadTickets().map((x) => [x.id, x.storage])).toEqual([['A', 'local'], ['B', 'saved']]);
  });
});
