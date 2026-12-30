import { loadVersioned, saveVersioned } from './storage';
import type { OfferRow } from './offers';

export interface Criterion { id: string; label: string; weight: number } // weight 1-5
/** offerId -> criterionId -> rating 1-5 */
export type Ratings = Record<string, Record<string, number>>;
export interface DecisionSheet { criteria: Criterion[]; ratings: Ratings }

export const DECISION_KEY = 'dualmind.offerDecision';
export const MAX_CRITERIA = 8;
export const MAX_LABEL = 30;
/** Built-in criterion: scored from the take-home comparison, never rated by hand. */
export const TAKE_HOME_ID = 'takehome';

export const defaultSheet = (): DecisionSheet => ({
  criteria: [
    { id: 'growth', label: 'Growth', weight: 3 },
    { id: 'balance', label: 'Work-life balance', weight: 3 },
    { id: 'learning', label: 'Learning', weight: 3 },
  ],
  ratings: {},
});

const clamp5 = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) ? Math.min(5, Math.max(1, Math.round(n))) : null);

/** Error text for a new criterion label, or '' when fine. */
export function validateCriterion(label: string, existing: Criterion[]): string {
  const t = label.trim();
  if (!t) return 'Name the criterion, e.g. Commute';
  if (t.length > MAX_LABEL) return `Keep it under ${MAX_LABEL} characters`;
  if (existing.length >= MAX_CRITERIA) return `At most ${MAX_CRITERIA} criteria`;
  if (existing.some((c) => c.label.toLowerCase() === t.toLowerCase()) || t.toLowerCase() === 'take-home') return 'That criterion is already listed';
  return '';
}

export function addCriterion(s: DecisionSheet, label: string, now: number = Date.now()): DecisionSheet {
  return { ...s, criteria: [...s.criteria, { id: `c${now.toString(36)}${s.criteria.length}`, label: label.trim(), weight: 3 }] };
}

export function removeCriterion(s: DecisionSheet, id: string): DecisionSheet {
  const ratings: Ratings = {};
  for (const [o, r] of Object.entries(s.ratings)) ratings[o] = Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));
  return { criteria: s.criteria.filter((c) => c.id !== id), ratings };
}

export const setWeight = (s: DecisionSheet, id: string, weight: number): DecisionSheet =>
  ({ ...s, criteria: s.criteria.map((c) => (c.id === id ? { ...c, weight: clamp5(weight) ?? c.weight } : c)) });

export function setRating(s: DecisionSheet, offerId: string, criterionId: string, rating: number | null): DecisionSheet {
  const mine = { ...(s.ratings[offerId] ?? {}) };
  const v = rating === null ? null : clamp5(rating);
  if (v === null) delete mine[criterionId]; else mine[criterionId] = v;
  return { ...s, ratings: { ...s.ratings, [offerId]: mine } };
}

export interface RankedOffer {
  id: string; name: string;
  score: number; // 0-100, weighted average of the criteria that were rated
  rated: number; // criteria with a rating (take-home counts when there are 2+ offers)
  total: number; // criteria that count for this sheet
  rank: number; // 1 = best; ties share a rank
}

/**
 * Weighted 0-100 score per offer. Take-home is a built-in criterion (weight `takeHomeWeight`) scored as
 * 5 x net / best net. Unrated criteria are left out of that offer's average instead of counting as zero,
 * so half-filled sheets stay honest; `rated` / `total` shows how complete each score is.
 */
export function rankOffers(rows: OfferRow[], s: DecisionSheet, takeHomeWeight = 3): RankedOffer[] {
  const top = Math.max(0, ...rows.map((r) => r.netYearly));
  const scored = rows.map((r) => {
    let sum = 0, wsum = 0, rated = 0;
    const parts: [number, number | undefined][] = s.criteria.map((c) => [c.weight, s.ratings[r.id]?.[c.id]]);
    if (top > 0) parts.push([takeHomeWeight, (5 * r.netYearly) / top]);
    for (const [w, v] of parts) { if (v !== undefined) { sum += w * v; wsum += w; rated++; } }
    return { id: r.id, name: r.name, score: wsum ? Math.round((sum / (wsum * 5)) * 1000) / 10 : 0, rated, total: parts.length, rank: 0 };
  });
  return scored.map((x) => ({ ...x, rank: 1 + scored.filter((y) => y.score > x.score).length }))
    .sort((a, b) => a.rank - b.rank);
}

export function loadSheet(): DecisionSheet {
  const parsed = loadVersioned<DecisionSheet>(DECISION_KEY, 1, (data) => {
    const d = data as Partial<DecisionSheet> | null;
    if (!d || !Array.isArray(d.criteria) || typeof d.ratings !== 'object' || !d.ratings) return null;
    const criteria = d.criteria.filter((c): c is Criterion => !!c && typeof c.id === 'string' && typeof c.label === 'string' && c.label.trim() !== '')
      .map((c) => ({ id: c.id, label: c.label.slice(0, MAX_LABEL), weight: clamp5(c.weight) ?? 3 })).slice(0, MAX_CRITERIA);
    const ratings: Ratings = {};
    for (const [o, r] of Object.entries(d.ratings)) {
      if (!r || typeof r !== 'object') continue;
      ratings[o] = {};
      for (const [k, v] of Object.entries(r)) { const n = clamp5(v); if (n !== null) ratings[o][k] = n; }
    }
    return { criteria, ratings };
  });
  return parsed.value ?? defaultSheet();
}

export const saveSheet = (s: DecisionSheet): void => saveVersioned(DECISION_KEY, 1, s);

/** Plain-text verdict for pasting into notes: ranked offers with score and completeness. */
export function decisionText(ranked: RankedOffer[], s: DecisionSheet): string {
  return ['Offer decision (weighted score out of 100)',
    ...ranked.map((r) => `${r.rank}. ${r.name}: ${r.score}${r.rated < r.total ? ` (${r.rated} of ${r.total} criteria rated)` : ''}`),
    `Criteria and weights: ${[...s.criteria.map((c) => `${c.label} ${c.weight}/5`), 'Take-home 3/5'].join(', ')}`,
  ].join('\n');
}
