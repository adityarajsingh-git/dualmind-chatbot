import { useState } from 'react';
import { LEAVE_TYPES, emptyLeaveForm, validateLeaveForm, calculateLeave, loadLeaveForm, saveLeaveForm } from '../utils/leaveBalance';
import type { LeaveForm, LeaveField, LeaveResult } from '../utils/leaveBalance';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

export default function LeaveCalculatorModal({ dark, onClose, onAsk }: Props) {
  const [leaveForm, setLeaveForm] = useState<LeaveForm>(loadLeaveForm);
  const [leaveErrors, setLeaveErrors] = useState<Record<string, string>>({});
  const [leaveResult, setLeaveResult] = useState<LeaveResult[] | null>(null);
  return (
      <div data-dm-modal role="dialog" aria-modal="true" aria-label="Leave balance calculator" className={dark ? 'dm-dark-modal' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
      }}>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateLeaveForm(leaveForm);
          setLeaveErrors(errs);
          setLeaveResult(Object.keys(errs).length ? null : calculateLeave(leaveForm));
        }} style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
            <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Leave balance calculator</h2>
            <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
          </div>
          <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Enter your yearly allotment and days taken (see the HR portal), plus days you plan to take. Blank counts as 0. Your numbers are remembered on this device.</p>
          {LEAVE_TYPES.map(t => (
            <fieldset key={t.key} style={{border: '1px solid #e5e7eb', borderRadius: '10px', margin: '0 0 10px', padding: '8px 12px 10px'}}>
              <legend style={{fontSize: '13px', fontWeight: 700, color: '#1e293b', padding: '0 4px'}}>{t.label}</legend>
              <div style={{display: 'flex', gap: '8px'}}>
                {([['allotted', 'Allotted'], ['taken', 'Taken'], ['planned', 'Planning']] as [LeaveField, string][]).map(([f, label]) => {
                  const err = leaveErrors[`${t.key}.${f}`];
                  return (
                    <label key={f} style={{flex: 1, minWidth: 0, fontSize: '12px', fontWeight: 600, color: '#374151'}}>
                      {label}
                      <input type="text" inputMode="decimal" value={leaveForm[t.key][f]} aria-invalid={!!err}
                        onChange={e => { const v = e.target.value; setLeaveForm(prev => { const next = { ...prev, [t.key]: { ...prev[t.key], [f]: v } }; saveLeaveForm(next); return next; }); setLeaveResult(null); }}
                        style={{width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'}}/>
                      {err && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{err}</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <div style={{display: 'flex', gap: '8px', marginBottom: '4px'}}>
            <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Calculate</button>
            <button type="button" onClick={() => { setLeaveForm(emptyLeaveForm()); saveLeaveForm(emptyLeaveForm()); setLeaveErrors({}); setLeaveResult(null); }} style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reset</button>
          </div>
          <div role="status">
            {leaveResult && leaveResult.length === 0 && (
              <p style={{fontSize: '13px', color: '#64748b'}}>Fill in at least one leave type to see your balance.</p>
            )}
            {leaveResult && leaveResult.length > 0 && (
              <div style={{marginTop: '12px'}}>
                {leaveResult.map(r => (
                  <div key={r.key} style={{backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', marginBottom: '8px', fontSize: '13px', color: '#334155'}}>
                    <div style={{fontWeight: 700, color: '#1e293b'}}>{r.label}: {r.afterPlan} {r.afterPlan === 1 ? 'day' : 'days'} left</div>
                    <div>Balance before your plan: {r.remaining} days.</div>
                    {r.lwp > 0 && <div style={{color: '#b45309', fontWeight: 600}}>⚠️ {r.lwp} {r.lwp === 1 ? 'day' : 'days'} would be Leave Without Pay, adjusted in that month's salary.</div>}
                    {r.carryForward > 0 && <div>Carries into next year: {r.carryForward} days (max 30).</div>}
                    {r.lapses > 0 && <div>Lapses at year end: {r.lapses} {r.lapses === 1 ? 'day' : 'days'}.</div>}
                  </div>
                ))}
                <button type="button" onClick={() => onAsk('What if I take more leave than my balance?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'}}>Ask in chat about leave beyond balance</button>
              </div>
            )}
          </div>
        </form>
      </div>
  );
}
