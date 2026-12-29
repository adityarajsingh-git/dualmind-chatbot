import { loadVersioned, saveVersioned } from './storage';
import { calculatePayroll, defaultPayrollForm, formatInr, parseAmount } from './payroll';
import { MAX_CTC } from './offers';
import type { Offer } from './offers';
import type { PayrollForm } from './payroll';

/** Figures the user wants to ask for, as typed (strings), kept per offer id. */
export interface NegotiationDraft { current: string; floor: string; target: string; reason: string; name: string }

export const NEGOTIATION_KEY = 'dualmind.negotiation';
export const MAX_REASON = 240;
export const MAX_NAME = 60;

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** A starting point: ask for ~15% more, and don't go below ~5% more. Rounded to the nearest ₹10,000. */
export function suggestFigures(offer: Offer): Pick<NegotiationDraft, 'floor' | 'target'> {
  return { floor: String(roundTo(offer.ctc * 1.05, 10_000)), target: String(roundTo(offer.ctc * 1.15, 10_000)) };
}

export const emptyNegotiation = (offer: Offer): NegotiationDraft => ({ current: '', reason: '', name: '', ...suggestFigures(offer) });

/** Field errors keyed current | floor | target | reason | name. The target must beat the offer, the floor must not exceed the target. */
export function validateNegotiation(offer: Offer, d: NegotiationDraft): Record<string, string> {
  const e: Record<string, string> = {};
  const target = parseAmount(d.target, MAX_CTC);
  const floor = parseAmount(d.floor, MAX_CTC);
  const current = parseAmount(d.current, MAX_CTC);
  if (target === null || target === 0) e.target = 'Enter the yearly CTC you want, e.g. 1400000';
  else if (target <= offer.ctc) e.target = `Ask for more than the offer (${formatInr(offer.ctc)})`;
  if (floor === null || floor === 0) e.floor = 'Enter the lowest yearly CTC you would accept';
  else if (!e.target && target !== null && floor > target) e.floor = 'The lowest figure cannot be above your target';
  if (current === null) e.current = 'Enter an amount, or leave blank';
  if (d.reason.length > MAX_REASON) e.reason = `Keep this under ${MAX_REASON} characters`;
  if (d.name.length > MAX_NAME) e.name = `Keep your name under ${MAX_NAME} characters`;
  return e;
}

export interface Scenario {
  label: 'Offer' | 'Lowest I would accept' | 'My target';
  ctc: number;
  netMonthly: number;
  /** % more than the offer */
  upliftPct: number;
  /** % hike over the current CTC; null when no current CTC was given */
  hikePct: number | null;
}

const pct = (a: number, b: number) => Math.round(((a - b) / b) * 1000) / 10;

/** Offer / floor / target side by side. Take-home is worked out like in Compare offers: fixed pay only, with the saved salary percentages. */
export function scenarios(offer: Offer, d: NegotiationDraft, form: PayrollForm = defaultPayrollForm()): Scenario[] {
  const current = parseAmount(d.current, MAX_CTC) ?? 0;
  const make = (label: Scenario['label'], ctc: number): Scenario => {
    const fixed = ctc * (1 - offer.variablePct / 100);
    const r = calculatePayroll({ ...form, gross: String(Math.round((fixed / 12) * 100) / 100) });
    return { label, ctc, netMonthly: r.netMonthly, upliftPct: pct(ctc, offer.ctc), hikePct: current > 0 ? pct(ctc, current) : null };
  };
  return [
    make('Offer', offer.ctc),
    make('Lowest I would accept', parseAmount(d.floor, MAX_CTC) ?? 0),
    make('My target', parseAmount(d.target, MAX_CTC) ?? 0),
  ];
}

/** Short tips that depend on the figures, never generic filler. */
export function talkingPoints(offer: Offer, d: NegotiationDraft): string[] {
  const target = parseAmount(d.target, MAX_CTC) ?? 0;
  const current = parseAmount(d.current, MAX_CTC) ?? 0;
  const points = ['Be specific: name one figure and the reason for it, rather than a range.'];
  const up = pct(target, offer.ctc);
  if (up > 30) points.push(`Your target is ${up}% above the offer. That is a big jump; be ready to show market data or a competing offer.`);
  else if (up > 0) points.push(`Your target is ${up}% above the offer, within the range most employers will discuss.`);
  if (current > 0 && target > 0) points.push(`It is a ${pct(target, current)}% hike over your current CTC of ${formatInr(current)}.`);
  if (offer.variablePct > 0) points.push(`${offer.variablePct}% of this CTC is variable. Ask to raise the fixed part, since variable pay is not guaranteed.`);
  if (offer.noticeDays > 30) points.push(`You must serve ${offer.noticeDays} days of notice. Ask whether the company will buy out part of it or accept a later joining date.`);
  points.push('If salary is fixed, ask about a joining bonus, a review after 6 months, or extra leave.');
  return points;
}

/** Counter-offer email. Call only with valid input. The reason line is optional; the figure is always asked for politely and once. */
export function counterEmail(offer: Offer, d: NegotiationDraft): string {
  const target = parseAmount(d.target, MAX_CTC) ?? 0;
  const reason = d.reason.trim().replace(/[.\s]+$/, '');
  return [
    `Subject: Offer for ${offer.name}: a request`,
    '',
    'Dear Hiring Team,',
    '',
    `Thank you for the offer. I am excited about the role and the team at ${offer.name}, and I would like to join.`,
    '',
    `Before I accept, I would like to ask whether the yearly CTC can be revised to ${formatInr(target)}${reason ? `. ${reason[0].toUpperCase()}${reason.slice(1)}.` : '.'} ` +
      `The offered figure is ${formatInr(offer.ctc)}, so this is a request for ${formatInr(target - offer.ctc)} more.`,
    '',
    'I am happy to discuss this on a call at a time that suits you.',
    '',
    'Thank you for your time and consideration.',
    '',
    'Warm regards,',
    d.name.trim() || '[Your name]',
    '',
  ].join('\n');
}

type Store = Record<string, NegotiationDraft>;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

export function loadNegotiations(): Store {
  return loadVersioned<Store>(NEGOTIATION_KEY, 1, (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const out: Store = {};
    for (const [id, v] of Object.entries(data as Record<string, Record<string, unknown>>)) {
      if (v && typeof v === 'object') out[id] = { current: str(v.current, 14), floor: str(v.floor, 14), target: str(v.target, 14), reason: str(v.reason, MAX_REASON), name: str(v.name, MAX_NAME) };
    }
    return out;
  }).value ?? {};
}

export const saveNegotiations = (s: Store): void => saveVersioned(NEGOTIATION_KEY, 1, s);
