export type SlipKind = 'earning' | 'deduction' | 'info';

export interface SlipTopic { match: RegExp; name: string; kind: SlipKind; text: string }

// Order matters: the first match wins, so specific names come before generic ones.
export const SLIP_TOPICS: SlipTopic[] = [
  { match: /\b(professional|prof\.?)\s*tax|\bpt\b/i, name: 'Professional tax', kind: 'deduction', text: 'A small state tax on salaried income, usually a fixed amount each month.' },
  { match: /\b(tds|income\s*tax|tax deducted)/i, name: 'Income tax (TDS)', kind: 'deduction', text: 'Tax your employer deducts from salary and pays to the government on your behalf. It depends on your tax regime and declarations.' },
  { match: /employer.*(pf|provident)|(pf|provident).*employer/i, name: 'Employer PF contribution', kind: 'info', text: 'Your employer\'s share into the provident fund. It is part of your CTC but normally does not reach your bank account.' },
  { match: /\b(epf|pf|provident)/i, name: 'Provident fund (PF)', kind: 'deduction', text: 'Retirement saving: a percentage of basic pay goes to your PF account. It is your money and you get it back later.' },
  { match: /\besi\b|state insurance/i, name: 'ESI', kind: 'deduction', text: 'Employee State Insurance: medical cover for lower salary bands.' },
  { match: /gratuity/i, name: 'Gratuity', kind: 'info', text: 'A benefit paid after 5 years of service. It is usually shown on the slip but not paid monthly.' },
  { match: /\bnps\b|pension/i, name: 'Pension (NPS)', kind: 'deduction', text: 'Contribution to a pension account. It can reduce your taxable income depending on the regime.' },
  { match: /loan|advance|recover/i, name: 'Loan / advance recovery', kind: 'deduction', text: 'Money taken earlier (salary advance or loan) being repaid from this month\'s pay.' },
  { match: /notice/i, name: 'Notice period recovery', kind: 'deduction', text: 'Pay withheld for notice days not served.' },
  { match: /insurance|mediclaim/i, name: 'Insurance premium', kind: 'deduction', text: 'Your share of the group health or life insurance premium.' },
  { match: /\bbasic\b/i, name: 'Basic salary', kind: 'earning', text: 'The core fixed part of your pay. PF and several other components are calculated from it.' },
  { match: /\bhra\b|house rent/i, name: 'House rent allowance (HRA)', kind: 'earning', text: 'Pays towards rent. Part of it can be tax exempt if you pay rent and submit proofs (old regime).' },
  { match: /special/i, name: 'Special allowance', kind: 'earning', text: 'The balancing part of your fixed pay after basic, HRA and other named allowances. Fully taxable.' },
  { match: /conveyance|transport/i, name: 'Conveyance / transport allowance', kind: 'earning', text: 'A fixed allowance for commuting costs.' },
  { match: /\blta\b|leave travel/i, name: 'Leave travel allowance (LTA)', kind: 'earning', text: 'Covers holiday travel within India. It is tax exempt only when you claim it with bills.' },
  { match: /medical/i, name: 'Medical allowance', kind: 'earning', text: 'A fixed allowance towards medical expenses.' },
  { match: /bonus|incentive|variable/i, name: 'Bonus / variable pay', kind: 'earning', text: 'Performance-linked pay. It can change from month to month.' },
  { match: /encash/i, name: 'Leave encashment', kind: 'earning', text: 'Payment for unused leave days.' },
  { match: /reimburse/i, name: 'Reimbursement', kind: 'earning', text: 'Expenses you claimed (travel, phone, meals) paid back to you. Usually not taxed.' },
  { match: /meal|food/i, name: 'Meal allowance', kind: 'earning', text: 'A fixed allowance or coupon value for meals.' },
  { match: /allowance|arrear/i, name: 'Other allowance / arrears', kind: 'earning', text: 'An extra payment on top of basic. Ask HR what it covers if the name is unclear.' },
];

export interface SlipLine {
  label: string;
  amount: number;
  kind: SlipKind | 'unknown';
  name: string; // friendly name, or the typed label when unknown
  text: string; // plain explanation, empty when unknown
}

export interface SlipSummary { gross: number | null; deductions: number | null; net: number | null }

export interface SlipResult {
  lines: SlipLine[];
  earnings: number;
  deductions: number;
  computedNet: number;
  stated: SlipSummary;
  skipped: string[]; // lines with no amount that were not headings
  warnings: string[];
}

export const MAX_SLIP_CHARS = 4000;
const AMOUNT = /(?:₹|rs\.?|inr)?\s*(-?\d[\d,]*(?:\.\d{1,2})?)\s*(?:\/-)?\s*$/i;
const HEADING = /^(earnings?|deductions?|income|salary details?|allowances?|payslip|pay slip|employer contributions?|[a-z ]{0,20}month)\s*:?$/i;

const round2 = (n: number) => Math.round(n * 100) / 100;

function sectionOf(line: string): SlipKind | null {
  if (/^(earnings?|income|allowances?)\b/i.test(line)) return 'earning';
  if (/^deductions?\b/i.test(line)) return 'deduction';
  if (/^employer\b/i.test(line)) return 'info';
  return null;
}

/** Splits "Basic: ₹50,000" into label and amount. Returns null when the line has no trailing amount. */
export function splitLine(raw: string): { label: string; amount: number } | null {
  const m = raw.trim().match(AMOUNT);
  if (!m || m.index === undefined) return null;
  const amount = Number(m[1].replace(/,/g, ''));
  const label = raw.trim().slice(0, m.index).replace(/[:\-–|=\t₹]+\s*$/g, '').replace(/\s+(rs\.?|inr)$/i, '').trim();
  if (!label || !Number.isFinite(amount)) return null;
  return { label, amount };
}

/** Explains each pasted payslip line and cross-checks the totals. Nothing is stored or sent anywhere. */
export function explainSlip(text: string): SlipResult {
  const lines: SlipLine[] = [];
  const skipped: string[] = [];
  const stated: SlipSummary = { gross: null, deductions: null, net: null };
  let section: SlipKind | null = null;
  for (const raw of text.slice(0, MAX_SLIP_CHARS).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parsed = splitLine(line);
    if (!parsed) {
      const sec = sectionOf(line);
      if (sec) section = sec;
      else if (!HEADING.test(line)) skipped.push(line.slice(0, 80));
      continue;
    }
    const { label, amount } = parsed;
    if (/^(net|take[- ]?home)/i.test(label) || /net\s*(pay|salary|payable)/i.test(label)) { stated.net = amount; continue; }
    if (/^(gross|total earnings?|total income)/i.test(label)) { stated.gross = amount; continue; }
    if (/^total\s+deductions?/i.test(label)) { stated.deductions = amount; continue; }
    const topic = SLIP_TOPICS.find(t => t.match.test(label));
    // A heading like "Deductions" decides the side only for names we do not know; known names keep their own kind.
    const kind: SlipLine['kind'] = topic ? topic.kind : section ?? 'unknown';
    lines.push({ label, amount, kind, name: topic?.name ?? label, text: topic?.text ?? '' });
  }
  const earnings = round2(lines.filter(l => l.kind === 'earning').reduce((s, l) => s + l.amount, 0));
  const deductions = round2(lines.filter(l => l.kind === 'deduction').reduce((s, l) => s + l.amount, 0));
  const computedNet = round2(earnings - deductions);
  const warnings: string[] = [];
  const unknown = lines.filter(l => l.kind === 'unknown');
  if (unknown.length) warnings.push(`${unknown.length} ${unknown.length === 1 ? 'line is' : 'lines are'} not counted because we could not tell if ${unknown.length === 1 ? 'it is' : 'they are'} pay or a deduction. Put them under an "Earnings" or "Deductions" heading.`);
  if (stated.gross !== null && lines.length && Math.abs(stated.gross - earnings) > 1) warnings.push(`The earnings we found add up to ${earnings}, but the slip says gross is ${stated.gross}. A line may be missing.`);
  if (stated.deductions !== null && Math.abs(stated.deductions - deductions) > 1) warnings.push(`The deductions we found add up to ${deductions}, but the slip says ${stated.deductions}. A line may be missing.`);
  if (stated.net !== null && lines.length && Math.abs(stated.net - computedNet) > 1) warnings.push(`Earnings minus deductions is ${computedNet}, but the slip says net pay is ${stated.net}. Check for a missing line or one counted on the wrong side.`);
  return { lines, earnings, deductions, computedNet, stated, skipped, warnings };
}
