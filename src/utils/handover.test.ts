// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { addTask, buildHandoverText, loadHandover, removeTask, saveHandover, sortTasks, summarize, taskState, toggleTask, validateTask } from './handover';
import type { HandoverTask } from './handover';

const today = new Date(2026, 11, 30, 10, 0);
const t = (over: Partial<HandoverTask>): HandoverTask => ({ id: 'a', title: 'Docs', owner: 'Asha', due: '', done: false, ...over });

describe('handover', () => {
  it('validates required fields and past dates', () => {
    expect(Object.keys(validateTask({ title: '', owner: '', due: '' }, today)).sort()).toEqual(['owner', 'title']);
    expect(validateTask({ title: 'x', owner: 'y', due: '2026-12-01' }, today).due).toMatch(/passed/);
    expect(validateTask({ title: 'x', owner: 'y', due: '2026-12-30' }, today)).toEqual({});
  });

  it('classifies and sorts by urgency', () => {
    const list = [t({ id: 'd', done: true }), t({ id: 'l', due: '2027-02-01' }), t({ id: 'u' }), t({ id: 's', due: '2026-12-31' }), t({ id: 'o', due: '2026-12-20' })];
    expect(list.map((x) => taskState(x, today))).toEqual(['done', 'later', 'undated', 'soon', 'overdue']);
    expect(sortTasks(list, today).map((x) => x.id)).toEqual(['o', 's', 'l', 'u', 'd']);
  });

  it('adds, toggles, removes and summarises', () => {
    let l = addTask([], { title: ' Docs ', owner: ' Asha ', due: '2027-01-05' }, 1);
    l = addTask(l, { title: 'Keys', owner: 'Ravi', due: '' }, 2);
    expect(l[0]).toMatchObject({ title: 'Docs', owner: 'Asha', done: false });
    l = toggleTask(l, l[0].id);
    expect(summarize(l, today)).toMatchObject({ total: 2, done: 1, percent: 50 });
    expect(removeTask(l, l[0].id)).toHaveLength(1);
  });

  it('builds text grouped by owner and is empty for no tasks', () => {
    expect(buildHandoverText([], today)).toBe('');
    const text = buildHandoverText([t({ id: '1', done: true }), t({ id: '2', title: 'Keys', owner: 'Ravi', due: '2027-01-02' })], today);
    expect(text).toContain('1 of 2 tasks done');
    expect(text).toContain('Ravi\n- [ ] Keys (due 2027-01-02)');
    expect(text).toContain('- [x] Docs');
  });

  it('drops bad stored entries and survives corrupt JSON', () => {
    localStorage.setItem('dualmind.handover', JSON.stringify({ v: 1, data: [{ id: 1 }, t({ due: 'nope' })] }));
    expect(loadHandover()).toEqual([t({ due: '' })]);
    localStorage.setItem('dualmind.handover', '{bad');
    expect(loadHandover()).toEqual([]);
    saveHandover([]);
    expect(localStorage.getItem('dualmind.handover')).toBeNull();
  });
});
