// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EMPTY_LOG, loadWorkLog, logDay, monthsIn, removeDay, saveWorkLog, setLimit, summarizeMonth, validateDay, workLogCsv } from './workLog';

const today = new Date(2026, 11, 30);
const d = (date: string, place: 'office' | 'wfh' | 'field' = 'office', hours = '8') => ({ date, place, hours });

describe('workLog', () => {
  it('validates date and hours', () => {
    expect(validateDay(d('2026-12-29'), today)).toEqual({});
    expect(validateDay(d('2027-01-02'), today).date).toMatch(/future/);
    expect(validateDay(d('2026-12-29', 'office', ''), today).hours).toBeTruthy();
    expect(validateDay(d('2026-12-29', 'office', '0'), today).hours).toBeTruthy();
    expect(validateDay(d('2026-12-29', 'office', '17'), today).hours).toBeTruthy();
    expect(validateDay(d('2026-12-29', 'office', '7.3'), today).hours).toMatch(/half/);
    expect(validateDay(d('2026-12-29', 'office', '7.5'), today)).toEqual({});
  });

  it('keeps one entry per date, newest first', () => {
    let l = logDay(EMPTY_LOG, d('2026-12-01'));
    l = logDay(l, d('2026-12-03', 'wfh'));
    l = logDay(l, d('2026-12-01', 'wfh', '6'));
    expect(l.days).toEqual([{ date: '2026-12-03', place: 'wfh', hours: 8 }, { date: '2026-12-01', place: 'wfh', hours: 6 }]);
    expect(removeDay(l, '2026-12-03').days).toHaveLength(1);
  });

  it('summarises a month and flags WFH days over the allowance', () => {
    let l = setLimit(EMPTY_LOG, '1');
    l = logDay(l, d('2026-12-01', 'wfh', '8'));
    l = logDay(l, d('2026-12-02', 'wfh', '7'));
    l = logDay(l, d('2026-12-03', 'office', '9'));
    l = logDay(l, d('2026-11-30', 'field', '4'));
    expect(monthsIn(l)).toEqual(['2026-12', '2026-11']);
    expect(summarizeMonth(l, '2026-12')).toMatchObject({ days: 3, hours: 24, avgHours: 8, wfhOver: 1, byPlace: { wfh: 2, office: 1, field: 0 } });
    expect(summarizeMonth(EMPTY_LOG, '2026-12')).toMatchObject({ days: 0, avgHours: 0, wfhOver: 0 });
    expect(setLimit(l, 'abc').wfhLimit).toBe(0);
    expect(setLimit(l, '99').wfhLimit).toBe(31);
  });

  it('exports a month as CSV, oldest first', () => {
    const l = logDay(logDay(EMPTY_LOG, d('2026-12-03', 'wfh')), d('2026-12-01'));
    expect(workLogCsv(l, '2026-12')).toBe('Date,Place,Hours\r\n2026-12-01,Office,8\r\n2026-12-03,Work from home,8\r\n');
    expect(workLogCsv(l, '2026-11')).toBe('Date,Place,Hours\r\n');
  });

  it('round-trips storage, drops bad rows and survives corrupt JSON', () => {
    saveWorkLog(setLimit(logDay(EMPTY_LOG, d('2026-12-01')), '8'));
    expect(loadWorkLog()).toEqual({ days: [{ date: '2026-12-01', place: 'office', hours: 8 }], wfhLimit: 8 });
    localStorage.setItem('dualmind.workLog', JSON.stringify({ v: 1, data: { days: [{ date: 'x', place: 'office', hours: 8 }, { date: '2026-12-01', place: 'moon', hours: 8 }], wfhLimit: -3 } }));
    expect(loadWorkLog()).toEqual(EMPTY_LOG);
    localStorage.setItem('dualmind.workLog', '{bad');
    expect(loadWorkLog()).toEqual(EMPTY_LOG);
    saveWorkLog(EMPTY_LOG);
    expect(localStorage.getItem('dualmind.workLog')).toBeNull();
  });
});
