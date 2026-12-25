import { loadVersioned, saveVersioned } from './storage';
import { parseDate } from './leaveRequests';
import { calculatePayroll, defaultPayrollForm, formatInr, parseAmount } from './payroll';
import { toCsv } from './exportFile';
import type { PayrollForm } from './payroll';

export interface Offer {
  id: string;
  name: string; // company or role label
  ctc: number; // annual CTC, rupees
  variablePct: number; // share of CTC that is variable / bonus, 0-100
  joiningDate: string; // YYYY-MM-DD or ''
  noticeDays: number; // days the candidate must still serve at the current employer
}

export interface OfferDraft { name: string; ctc: string; variablePct: string; joiningDate: string; noticeDays: string }

export const OFFERS_KEY = 'dualmind.offers';
export const MAX_OFFERS = 5;
export const MAX_NAME = 60;
export const MAX_CTC = 1_000_000_000;

export const emptyOfferDraft = (): OfferDraft => ({ name: '', ctc: '', variablePct: '0', joiningDate: '', noticeDays: '' });

/** Field errors keyed name | ctc | variablePct | joiningDate | noticeDays. */
export function validateOffer(d: OfferDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!d.name.trim()) errors.name = 'Give the offer a name, e.g. the company';
  else if (d.name.trim().length > MAX_NAME) errors.name = `Keep the name under ${MAX_NAME} characters`;
  const ctc = parseAmount(d.ctc, MAX_CTC);
  if (ctc === null || ctc === 0) errors.ctc = 'Enter the yearly CTC, e.g. 1200000';
  if (parseAmount(d.variablePct, 100) === null) errors.variablePct = 'Enter a percentage from 0 to 100';
  if (d.joiningDate && !parseDate(d.joiningDate)) errors.joiningDate = 'Pick a valid date';
  if (!/^\d{0,3}$/.test(d.noticeDays.trim())) errors.noticeDays = 'Enter whole days, 0 to 999';
  return errors;
}

/** Call only with a valid draft. Newest offer goes last so the table reads in the order they were added. */
export function addOffer(list: Offer[], d: OfferDraft, now: Date = new Date()): Offer[] {
  const offer: Offer = {
    id: `OF-${now.getTime().toString(36).toUpperCase()}-${list.length}`,
    name: d.name.trim(), ctc: parseAmount(d.ctc, MAX_CTC) ?? 0,
    variablePct: parseAmount(d.variablePct, 100) ?? 0,
    joiningDate: d.joiningDate, noticeDays: Number(d.noticeDays.trim() || 0),
  };
  return [...list, offer].slice(0, MAX_OFFERS);
}

export const removeOffer = (list: Offer[], id: string): Offer[] => list.filter((o) => o.id !== id);

export interface OfferRow extends Offer {
  fixedYearly: number;
  variableYearly: number; // before tax, not guaranteed
  netMonthly: number; // from the fixed part only
  netYearly: number;
  netVsBest: number; // 0 for the best offer, negative otherwise
  best: boolean;
}

/**
 * Take-home per offer: fixed pay (CTC minus the variable share) is run through the salary estimator with the
 * user's own saved percentages. Variable pay is listed separately because it is neither guaranteed nor taxed here.
 */
export function compareOffers(offers: Offer[], form: PayrollForm = defaultPayrollForm()): OfferRow[] {
  const rows = offers.map((o) => {
    const variableYearly = Math.round(o.ctc * (o.variablePct / 100) * 100) / 100;
    const fixedYearly = Math.round((o.ctc - variableYearly) * 100) / 100;
    const r = calculatePayroll({ ...form, gross: String(Math.round((fixedYearly / 12) * 100) / 100) });
    return { ...o, fixedYearly, variableYearly, netMonthly: r.netMonthly, netYearly: r.netYearly, netVsBest: 0, best: false };
  });
  const top = Math.max(0, ...rows.map((r) => r.netYearly));
  // With a single offer there is nothing to beat; with ties every top offer is marked best.
  return rows.map((r) => ({ ...r, netVsBest: Math.round((r.netYearly - top) * 100) / 100, best: rows.length > 1 && r.netYearly === top }));
}

/** Days from `today` until the joining date (negative = already past); null when no date was given. */
export function daysUntilJoining(o: Offer, today: Date = new Date()): number | null {
  const d = parseDate(o.joiningDate);
  if (!d) return null;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((d.getTime() - t.getTime()) / 86_400_000);
}

export function loadOffers(): Offer[] {
  const parsed = loadVersioned<Offer[]>(OFFERS_KEY, 1, (data) => {
    if (!Array.isArray(data)) return null;
    return data.filter((o): o is Offer => !!o && typeof o.id === 'string' && typeof o.name === 'string' && typeof o.ctc === 'number'
      && o.ctc > 0 && o.ctc <= MAX_CTC && typeof o.variablePct === 'number' && o.variablePct >= 0 && o.variablePct <= 100)
      .map((o) => ({ ...o, name: o.name.slice(0, MAX_NAME), joiningDate: typeof o.joiningDate === 'string' && parseDate(o.joiningDate) ? o.joiningDate : '',
        noticeDays: typeof o.noticeDays === 'number' && o.noticeDays >= 0 ? Math.min(999, Math.floor(o.noticeDays)) : 0 }))
      .slice(0, MAX_OFFERS);
  });
  return parsed.value ?? [];
}

export function saveOffers(list: Offer[]): void {
  saveVersioned(OFFERS_KEY, 1, list);
}

const header = (rows: OfferRow[]) => ['', ...rows.map((r) => r.name)];
const lines = (rows: OfferRow[]): (string | number)[][] => [
  header(rows),
  ['Yearly CTC (INR)', ...rows.map((r) => r.ctc)],
  ['Fixed pay / year (INR)', ...rows.map((r) => r.fixedYearly)],
  ['Variable / year (INR)', ...rows.map((r) => r.variableYearly)],
  ['Take-home / month (INR)', ...rows.map((r) => r.netMonthly)],
  ['Take-home / year (INR)', ...rows.map((r) => r.netYearly)],
  ['Joining date', ...rows.map((r) => r.joiningDate || 'Not set')],
  ['Notice to serve (days)', ...rows.map((r) => r.noticeDays)],
];

/** Comparison table as CSV: one column per offer, plain numbers. */
export const offersToCsv = (rows: OfferRow[]): string => toCsv(lines(rows));

/** Short plain-text summary for pasting into a message; marks the best offer when there is one. */
export function offersToText(rows: OfferRow[]): string {
  return ['Offer comparison (estimates)', ...rows.map((r) =>
    `- ${r.name}${r.best ? ' [highest take-home]' : ''}: CTC ${formatInr(r.ctc)}/yr, take-home ${formatInr(r.netMonthly)}/month (${formatInr(r.netYearly)}/yr)`
    + `${r.joiningDate ? `, joining ${r.joiningDate}` : ''}${r.noticeDays ? `, notice ${r.noticeDays} days` : ''}`),
  ].join('\n');
}
