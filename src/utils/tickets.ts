export type TicketStorage = 'pending' | 'saved' | 'local';

export interface Ticket {
  id: string;
  mode: string;
  summary: string; // first thing the user asked
  feedback: string;
  createdAt: string; // ISO date
  storage: TicketStorage; // saved = stored in the backend, local = only in this browser
}

export const TICKETS_KEY = 'dualmind.tickets';
export const MAX_TICKETS = 50;

const STORAGES: TicketStorage[] = ['pending', 'saved', 'local'];

export function loadTickets(): Ticket[] {
  try {
    const list = JSON.parse(localStorage.getItem(TICKETS_KEY) ?? '[]');
    if (!Array.isArray(list)) return [];
    // A ticket still "pending" at load time lost its save request (page refreshed mid-save): it only exists locally.
    return list
      .filter((t) => t && typeof t.id === 'string' && STORAGES.includes(t.storage))
      .map((t) => (t.storage === 'pending' ? { ...t, storage: 'local' } : t));
  } catch {
    return [];
  }
}

export function persistTickets(list: Ticket[]): void {
  try {
    localStorage.setItem(TICKETS_KEY, JSON.stringify(list));
  } catch { /* storage full or blocked: the in-memory list still works for this session */ }
}

/** Newest first, capped so storage cannot grow without bound. */
export function addTicket(list: Ticket[], t: Ticket): Ticket[] {
  return [t, ...list].slice(0, MAX_TICKETS);
}

export function setTicketStorage(list: Ticket[], id: string, storage: TicketStorage): Ticket[] {
  return list.map((t) => (t.id === id ? { ...t, storage } : t));
}

export function removeTicket(list: Ticket[], id: string): Ticket[] {
  return list.filter((t) => t.id !== id);
}

export const STORAGE_LABEL: Record<TicketStorage, string> = {
  pending: 'Saving…',
  saved: 'Sent to the support team',
  local: 'Saved on this device only'
};
