import { parseDate } from './leaveRequests';

export interface LetterInput {
  name: string;
  role: string;
  manager: string;
  reason: string; // optional one line, e.g. "to pursue a new opportunity"
  resign: string; // YYYY-MM-DD
  lastWorkingDay: string; // YYYY-MM-DD
}

export const MAX_FIELD = 80;
export const MAX_REASON = 160;

export const letterDate = (iso: string): string =>
  parseDate(iso)!.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** Field errors keyed name | manager | role | reason. Only the name is required. */
export function validateLetterInput(i: LetterInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!i.name.trim()) e.name = 'Enter your name so the letter can be signed';
  for (const k of ['name', 'role', 'manager'] as const) if (i[k].length > MAX_FIELD) e[k] = `Keep this under ${MAX_FIELD} characters`;
  if (i.reason.length > MAX_REASON) e.reason = `Keep the reason under ${MAX_REASON} characters`;
  return e;
}

/** A short, polite resignation letter. Call only with valid input and valid dates. */
export function resignationLetter(i: LetterInput): string {
  const role = i.role.trim();
  const reason = i.reason.trim().replace(/[.\s]+$/, '');
  return [
    `Date: ${letterDate(i.resign)}`,
    '',
    `Dear ${i.manager.trim() || 'Manager'},`,
    '',
    'Subject: Resignation',
    '',
    `I am writing to resign from my position${role ? ` as ${role}` : ''}${reason ? `, ${reason}` : ''}. ` +
      `As per my notice period, my last working day will be ${letterDate(i.lastWorkingDay)}.`,
    '',
    'I will make sure my work is handed over properly and will help with a smooth transition during my notice period. ' +
      'Please let me know the next steps for the exit formalities, clearance and full and final settlement.',
    '',
    'Thank you for the support and the opportunities I have had here.',
    '',
    'Sincerely,',
    i.name.trim(),
  ].join('\n') + '\n';
}

/** A handover document skeleton to fill in. Call only with valid input and valid dates. */
export function handoverTemplate(i: LetterInput): string {
  const sections = [
    'Ongoing work: what is in progress, its status, next step and deadline',
    'Recurring tasks: what has to be done daily, weekly or monthly, and how',
    'Key contacts: people inside and outside the team, and what each one needs from you',
    'Access and tools: systems, shared drives, accounts and who should take them over',
    'Documents and links: where the important files, reports and runbooks live',
    'Open risks and pending decisions: anything that may go wrong after you leave',
  ];
  return [
    `Handover note: ${i.name.trim()}${i.role.trim() ? `, ${i.role.trim()}` : ''}`,
    `Last working day: ${letterDate(i.lastWorkingDay)}`,
    ...(i.manager.trim() ? [`Prepared for: ${i.manager.trim()}`] : []),
    '',
    ...sections.flatMap((s, n) => [`${n + 1}. ${s}`, '   - ', '']),
  ].join('\n');
}
