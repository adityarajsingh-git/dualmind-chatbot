export interface TicketPayload {
  ticketId: string;
  mode: string;
  feedback: string;
  initialQuery: string;
}

// Best-effort save to the optional MongoDB backend (api/tickets).
// Never throws — the local ticket flow works with or without a deployed
// backend. Resolves 'saved' only on 201 (stored in the database); anything else
// (offline, no DB configured -> 200, errors) is 'local'.
export async function saveTicket(payload: TicketPayload): Promise<'saved' | 'local'> {
  try {
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.status === 201 ? 'saved' : 'local';
  } catch {
    return 'local'; // no backend reachable
  }
}
