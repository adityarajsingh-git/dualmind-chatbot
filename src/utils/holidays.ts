// Sample company holiday calendar. Real companies publish theirs on the HR portal; edit this list to match.
export interface Holiday { date: string; name: string } // date is YYYY-MM-DD

export const HOLIDAYS: Holiday[] = [
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-01-26', name: 'Republic Day' },
  { date: '2027-03-22', name: 'Holi' },
  { date: '2027-08-15', name: 'Independence Day' },
  { date: '2027-10-02', name: 'Gandhi Jayanti' },
  { date: '2027-10-29', name: 'Diwali' },
  { date: '2027-12-25', name: 'Christmas Day' },
];

export const HOLIDAY_DATES: ReadonlySet<string> = new Set(HOLIDAYS.map((h) => h.date));

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/** Whole calendar days from today to the date; negative when past. Rounded so DST shifts do not skew it. */
export function daysUntil(date: string, today: Date = new Date()): number {
  return Math.round((parse(date).getTime() - midnight(today).getTime()) / 86_400_000);
}

/** Holidays from today on, soonest first; `month` is 1–12 to filter, or null for all. */
export function upcomingHolidays(month: number | null, today: Date = new Date()): Holiday[] {
  return HOLIDAYS.filter((h) => daysUntil(h.date, today) >= 0 && (month === null || parse(h.date).getMonth() + 1 === month))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Months (1–12) that still have an upcoming holiday, for the filter. */
export const monthsWithHolidays = (today: Date = new Date()) =>
  [...new Set(upcomingHolidays(null, today).map((h) => parse(h.date).getMonth() + 1))].sort((a, b) => a - b);

export function untilLabel(n: number): string {
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `in ${n} days`;
}
