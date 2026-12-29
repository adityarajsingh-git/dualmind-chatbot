import { useState } from 'react';
import { MAX_PLAN_LEAVE, suggestBreaks, valueOf } from '../utils/leavePlanner';
import type { Break } from '../utils/leavePlanner';
import { loadLeaveRequests, parseDate } from '../utils/leaveRequests';
import { daysUntil, untilLabel } from '../utils/holidays';

interface Props {
  dark: boolean;
  onClose: () => void;
  /** Open Request leave with these dates filled in */
  onRequest: (from: string, to: string) => void;
}

const fmt = (iso: string) => {
  const d = parseDate(iso);
  return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : iso;
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function LeavePlannerModal({ dark, onClose, onRequest }: Props) {
  const [maxLeave, setMaxLeave] = useState(2);
  const today = new Date();
  const list: Break[] = suggestBreaks(maxLeave, loadLeaveRequests(), today);

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Leave planner" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Leave planner</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Long breaks around the company holidays, and how many leave days each one costs. Uses the sample holiday list and a Monday–Friday week; check the HR portal before you book.</p>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Leave days I can spare
          <select value={maxLeave} onChange={e => setMaxLeave(Number(e.target.value))}
            style={{display: 'block', width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px', marginBottom: '12px'}}>
            {Array.from({ length: MAX_PLAN_LEAVE + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? 'None (holidays only)' : `Up to ${plural(n, 'day')}`}</option>)}
          </select>
        </label>
        {list.length === 0 ? (
          <p role="status" style={{fontSize: '13px', color: '#64748b', margin: 0}}>
            No breaks to suggest{maxLeave === 0 ? ' without taking leave. Try allowing 1 or 2 leave days.' : ' in the next 12 months.'}
          </p>
        ) : (
          <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
            {list.map(b => {
              const v = valueOf(b);
              return (
                <li key={`${b.start}-${b.end}`} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 11px', fontSize: '13px', color: '#334155'}}>
                  <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px'}}>
                    <strong>{plural(b.totalDays, 'day')} off</strong>
                    <span style={{color: '#4f46e5', fontWeight: 600, whiteSpace: 'nowrap'}}>{untilLabel(daysUntil(b.start, today))}</span>
                  </div>
                  <div style={{color: '#64748b'}}>{fmt(b.start)} → {fmt(b.end)} · {b.holidays.join(', ')}</div>
                  <div style={{marginTop: '4px'}}>
                    {b.leaveDays === 0 ? 'No leave needed' : `Take ${plural(b.leaveDays, 'leave day')} (${b.leaveDates.map(fmt).join(', ')}) · ${v} days off per leave day`}
                  </div>
                  {b.overlapsRequest && <div role="note" style={{color: '#b45309', marginTop: '4px'}}>You already have a leave request on these dates.</div>}
                  {b.leaveDays > 0 && (
                    <button type="button" aria-label={`Request leave for ${fmt(b.leaveDates[0])}`} onClick={() => onRequest(b.leaveDates[0], b.leaveDates[b.leaveDates.length - 1])}
                      style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>Request this leave</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
