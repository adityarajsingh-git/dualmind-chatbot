import { buildSummary, filterByQuarter, quarterLabel } from './wins';
import type { Win } from './wins';
import { PROBATION_STEPS, calculateProbation, validateProbationForm } from './probation';
import type { ProbationForm } from './probation';
import type { HandoverTask } from './handover';

export interface PackSections { wins: boolean; probation: boolean; handover: boolean }
export const MAX_GOALS = 1000;

export interface PackInput {
  wins: Win[];
  quarter: string; // '' = all time
  probation: ProbationForm;
  handover: HandoverTask[];
  goals: string;
  sections: PackSections;
}

const WINS_HEAD = (s: string) => s.split('\n').slice(2).join('\n').trim(); // drop the title/count lines of buildSummary

function probationBlock(f: ProbationForm, today: Date): string[] {
  if (Object.keys(validateProbationForm(f)).length) return [];
  const r = calculateProbation(f, today);
  const iso = today.toISOString().slice(0, 10);
  const doneSteps = PROBATION_STEPS.filter((s) => f.done.includes(s.id));
  return [
    `Joined ${f.join}; probation of ${f.months} months, confirmation ${r.confirmation} (${r.phase === 'ended' ? 'completed' : r.phase === 'upcoming' ? 'not started' : `${r.percent}% through`})`,
    ...r.milestones.map((m) => `- ${m.label}: ${m.date}${m.date <= iso ? ' (passed)' : ''}`),
    doneSteps.length ? `Steps completed: ${doneSteps.map((s) => s.text.toLowerCase()).join('; ')}` : 'No probation steps ticked yet',
  ];
}

/** Which sections have something to say, so the UI can disable empty ones and explain why. */
export function availableSections(i: Omit<PackInput, 'goals' | 'sections'>): PackSections {
  return {
    wins: filterByQuarter(i.wins, i.quarter).length > 0,
    probation: Object.keys(validateProbationForm(i.probation)).length === 0,
    handover: i.handover.some((t) => t.done),
  };
}

/** One self-review document from what the user already logged. Returns '' when no selected section has content. */
export function buildReviewPack(i: PackInput, today: Date = new Date()): string {
  const avail = availableSections(i);
  const out: string[] = [];
  if (i.sections.wins && avail.wins) {
    const w = filterByQuarter(i.wins, i.quarter);
    out.push(`ACHIEVEMENTS (${w.length})`, WINS_HEAD(buildSummary(w, i.quarter)), '');
  }
  if (i.sections.probation && avail.probation) out.push('PROBATION', ...probationBlock(i.probation, today), '');
  if (i.sections.handover && avail.handover) {
    const done = i.handover.filter((t) => t.done);
    out.push(`HANDOVER COMPLETED (${done.length} of ${i.handover.length} tasks)`, ...done.map((t) => `- ${t.title} (handed to ${t.owner})`), '');
  }
  if (!out.length) return '';
  const goals = i.goals.trim().slice(0, MAX_GOALS);
  if (goals) out.push('GOALS FOR THE NEXT PERIOD', goals, '');
  return [`Self-review pack: ${quarterLabel(i.quarter)}`, `Prepared ${today.toISOString().slice(0, 10)}`, '', ...out].join('\n').trimEnd() + '\n';
}
