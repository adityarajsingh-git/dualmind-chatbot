import { useState } from 'react';
import { LEAVE_TYPES, loadLeaveForm } from '../utils/leaveBalance';
import type { LeaveKey } from '../utils/leaveBalance';
import { MAX_REASON, addLeaveRequest, balanceAfter, cancelLeaveRequest, loadLeaveRequests, requestedDays, saveLeaveRequests, validateLeaveRequest } from '../utils/leaveRequests';
import type { LeaveDraft, LeaveRequest } from '../utils/leaveRequests';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
  /** Dates to start the form with, e.g. from the leave planner */
  initial?: { from: string; to: string };
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const typeLabel = (k: LeaveKey) => LEAVE_TYPES.find(t => t.key === k)?.label ?? k;
const range = (r: LeaveRequest) => (r.from === r.to ? r.from : `${r.from} to ${r.to}`);

export default function LeaveRequestModal({ dark, onClose, onAsk, initial }: Props) {
  const [list, setList] = useState<LeaveRequest[]>(loadLeaveRequests);
  const [draft, setDraft] = useState<LeaveDraft>({ type: 'casual', from: initial?.from ?? '', to: initial?.to ?? '', half: false, reason: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const update = (patch: Partial<LeaveDraft>) => { setDraft(prev => ({ ...prev, ...patch })); setErrors({}); setDone(''); };
  const days = requestedDays(draft);
  const balance = days > 0 && !Object.keys(validateLeaveRequest(draft, list)).length ? balanceAfter(draft.type, loadLeaveForm(), list, days) : null;
  const open = list.filter(r => r.status === 'requested');
  const commit = (next: LeaveRequest[]) => { setList(next); saveLeaveRequests(next); };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Request leave" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Request leave</h2>
          <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Plan a leave and keep track of it. Requests are saved on this device only and are not sent to HR, so still apply in the HR portal. Weekends and company holidays are skipped.</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateLeaveRequest(draft, list);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addLeaveRequest(list, draft));
          setDone(`Saved ${days} ${days === 1 ? 'day' : 'days'} of ${typeLabel(draft.type)}. Remember to apply in the HR portal.`);
          setDraft({ type: draft.type, from: '', to: '', half: false, reason: '' });
        }}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '10px'}}>
            <label style={labelStyle}>Leave type
              <select value={draft.type} onChange={e => update({ type: e.target.value as LeaveKey })} style={field}>
                {LEAVE_TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
            <label style={labelStyle}>From
              <input type="date" value={draft.from} aria-invalid={!!errors.from} onChange={e => update({ from: e.target.value, to: draft.to || e.target.value })} style={{...field, borderColor: errors.from ? '#dc2626' : '#d1d5db'}}/>
              {errors.from && <span role="alert" style={errStyle}>{errors.from}</span>}
            </label>
            <label style={labelStyle}>To
              <input type="date" value={draft.to} min={draft.from || undefined} aria-invalid={!!errors.to} onChange={e => update({ to: e.target.value })} style={{...field, borderColor: errors.to ? '#dc2626' : '#d1d5db'}}/>
              {errors.to && <span role="alert" style={errStyle}>{errors.to}</span>}
            </label>
          </div>
          <label style={{...labelStyle, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px'}}>
            <input type="checkbox" checked={draft.half} onChange={e => update({ half: e.target.checked })}/> Half day (single date only)
          </label>
          {errors.half && <span role="alert" style={{...errStyle, marginTop: '-6px', marginBottom: '8px'}}>{errors.half}</span>}
          <label style={labelStyle}>Reason (optional)
            <textarea value={draft.reason} maxLength={MAX_REASON} rows={2} onChange={e => update({ reason: e.target.value })} style={{...field, resize: 'vertical', fontFamily: 'inherit'}}/>
          </label>
          {errors.overlap && <span role="alert" style={{...errStyle, marginTop: '8px'}}>{errors.overlap}</span>}
          <div role="status" style={{fontSize: '13px', color: '#334155', margin: '10px 0'}}>
            {days > 0 && !errors.overlap && <div>{days} {days === 1 ? 'working day' : 'working days'} of {typeLabel(draft.type)}.</div>}
            {balance && balance.lwp === 0 && <div>About {balance.remaining} {balance.remaining === 1 ? 'day' : 'days'} left after this, from your calculator numbers.</div>}
            {balance && balance.lwp > 0 && <div style={{color: '#b45309', fontWeight: 600}}>⚠️ {balance.lwp} {balance.lwp === 1 ? 'day' : 'days'} would be Leave Without Pay, adjusted in that month's salary.</div>}
            {done && <div style={{color: '#047857', fontWeight: 600}}>✓ {done}</div>}
          </div>
          <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Save request</button>
        </form>
        <h3 style={{fontSize: '14px', margin: '18px 0 8px'}}>Your requests</h3>
        {list.length === 0 && <p style={{fontSize: '13px', color: '#64748b', margin: 0}}>No leave requests yet. Pick dates above to plan one.</p>}
        <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {list.map(r => (
            <li key={r.id} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155', opacity: r.status === 'cancelled' ? 0.6 : 1}}>
              <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px'}}>
                <strong>{typeLabel(r.type)} · {r.days} {r.days === 1 ? 'day' : 'days'}{r.half ? ' (half)' : ''}</strong>
                <span style={{color: r.status === 'cancelled' ? '#64748b' : '#4f46e5', fontWeight: 600}}>{r.status === 'cancelled' ? 'Cancelled' : 'Saved'}</span>
              </div>
              <div>{range(r)}</div>
              {r.reason && <div style={{color: '#64748b'}}>{r.reason}</div>}
              {r.status === 'requested' && <button type="button" onClick={() => commit(cancelLeaveRequest(list, r.id))} aria-label={`Cancel request ${range(r)}`} style={{background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '4px', fontSize: '13px'}}>Cancel request</button>}
            </li>
          ))}
        </ul>
        {open.length > 0 && <div style={{fontSize: '12px', color: '#64748b', marginTop: '8px'}}>{open.length} open {open.length === 1 ? 'request' : 'requests'}, {open.reduce((s, r) => s + r.days, 0)} days in total.</div>}
        <button type="button" onClick={() => onAsk('How do I apply for leave?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '12px', fontSize: '13px'}}>Ask in chat how to apply for leave</button>
      </div>
    </div>
  );
}
