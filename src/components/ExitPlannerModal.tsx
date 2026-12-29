import { useState } from 'react';
import { EXIT_STEPS, calculateExit, defaultExitForm, exitProgress, exitSummary, loadExitForm, saveExitForm, validateExitForm } from '../utils/exitPlan';
import type { ExitForm } from '../utils/exitPlan';
import { loadLeaveForm } from '../utils/leaveBalance';
import { loadPayrollForm, formatInr } from '../utils/payroll';
import ExitLettersModal from './ExitLettersModal';
import { parseDate } from '../utils/leaveRequests';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
  /** Opens the Salary estimator so the money estimate can be filled in */
  onOpenSalary: () => void;
}

const inputStyle = (err?: string) => ({width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const);
const linkBtn = {background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '12px'} as const;
const longDate = (iso: string) => parseDate(iso)!.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function ExitPlannerModal({ dark, onClose, onAsk, onOpenSalary }: Props) {
  const [form, setForm] = useState<ExitForm>(loadExitForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [calculated, setCalculated] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
const [letters, setLetters] = useState(false);
  const update = (patch: Partial<ExitForm>, recalc = true) => {
    setForm(prev => { const next = { ...prev, ...patch }; saveExitForm(next); return next; });
    if (recalc) setCalculated(false);
  };
  // Salary and leave are read from what the user saved in their own modals; the plan itself needs only the three fields.
  const result = calculated && Object.keys(validateExitForm(form)).length === 0 ? calculateExit(form, loadPayrollForm(), loadLeaveForm()) : null;
  const { done, total } = exitProgress(form.done);
  const toggle = (id: string) => update({ done: form.done.includes(id) ? form.done.filter(x => x !== id) : [...form.done, id] }, false);

  return (
    <>
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Exit planner" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <form noValidate onSubmit={e => { e.preventDefault(); const errs = validateExitForm(form); setErrors(errs); setCalculated(Object.keys(errs).length === 0); }}
        style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Exit planner</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Plan your last working day and a rough final settlement. The resignation day counts as day one of the notice. Your inputs stay on this device.</p>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '12px'}}>
          <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Resignation date
            <input type="date" value={form.resign} aria-invalid={!!errors.resign} onChange={e => update({ resign: e.target.value })} style={inputStyle(errors.resign)} />
            {errors.resign && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors.resign}</span>}
          </label>
          <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Notice period (days)
            <input type="text" inputMode="numeric" value={form.notice} aria-invalid={!!errors.notice} onChange={e => update({ notice: e.target.value })} style={inputStyle(errors.notice)} />
            {errors.notice && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors.notice}</span>}
          </label>
          <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Days you will serve
            <input type="text" inputMode="numeric" placeholder="Full notice" value={form.serve} aria-invalid={!!errors.serve} onChange={e => update({ serve: e.target.value })} style={inputStyle(errors.serve)} />
            {errors.serve && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors.serve}</span>}
          </label>
        </div>
        <div style={{display: 'flex', gap: '8px'}}>
          <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Plan my exit</button>
          <button type="button" onClick={() => { setForm(defaultExitForm()); saveExitForm(defaultExitForm()); setErrors({}); setCalculated(false); }}
            style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reset</button>
        </div>

        <div role="status">
          {result && (
            <div style={{marginTop: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', color: '#334155'}}>
              <div style={{fontWeight: 700, color: '#1e293b'}}>Last working day: {longDate(result.lastWorkingDay)}</div>
              {result.moved && <div>Your notice ends on {longDate(result.lastDay)}, a weekend or company holiday, so the last working day is earlier.</div>}
              <div>Notice {result.noticeDays} days, serving {result.servedDays}{result.shortfall > 0 ? `, ${result.shortfall} days to buy out (needs your manager's and HR's agreement)` : ''}.</div>
              {result.money ? (
                <div style={{marginTop: '6px'}}>
                  <div>Final month salary (before tax): {formatInr(result.money.finalMonthPay)}</div>
                  {result.money.leaveDays > 0 && <div>+ Leave encashment, {result.money.leaveDays} earned days: {formatInr(result.money.leaveEncashment)}</div>}
                  {result.money.buyout > 0 && <div>− Notice buyout: {formatInr(result.money.buyout)}</div>}
                  <div style={{fontWeight: 700, color: '#1e293b', marginTop: '4px'}}>Estimated settlement: {formatInr(result.money.net)}</div>
                  <div style={{fontSize: '12px', color: '#64748b', marginTop: '4px'}}>An estimate on a 30-day month, before tax and other dues. Encashment uses basic pay and your earned leave left in the leave calculator. HR issues the real full and final statement.</div>
                </div>
              ) : (
                <div style={{fontSize: '12px', color: '#64748b', marginTop: '6px'}}>
                  For a money estimate, fill in the <button type="button" onClick={onOpenSalary} style={linkBtn}>Salary estimator</button> first.
                </div>
              )}
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(exitSummary(result, formatInr)); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }} style={{...linkBtn, marginTop: '8px', fontSize: '13px', color: copied === 'fail' ? '#dc2626' : '#4f46e5'}}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy summary'}</button>
              <button type="button" onClick={() => setLetters(true)} style={{...linkBtn, marginTop: '8px', marginLeft: '12px', fontSize: '13px'}}>Draft resignation letter &amp; handover note</button>
            </div>
          )}
        </div>

        <fieldset style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '8px 12px', margin: '14px 0 0'}}>
          <legend style={{fontSize: '13px', fontWeight: 700, padding: '0 6px', color: '#334155'}}>Exit checklist ({done} of {total})</legend>
          {EXIT_STEPS.map(s => (
            <div key={s.id} style={{display: 'flex', gap: '8px', alignItems: 'flex-start', justifyContent: 'space-between', padding: '6px 0', fontSize: '14px', color: '#1f2937'}}>
              <label style={{display: 'flex', gap: '8px', alignItems: 'flex-start', cursor: 'pointer'}}>
                <input type="checkbox" checked={form.done.includes(s.id)} onChange={() => toggle(s.id)} style={{marginTop: '3px'}} />
                <span>{s.text}</span>
              </label>
              <button type="button" aria-label={`Ask in chat: ${s.text}`} onClick={() => onAsk(s.ask)} style={{...linkBtn, whiteSpace: 'nowrap'}}>Ask</button>
            </div>
          ))}
        </fieldset>
      </form>
    </div>
    {letters && result && <ExitLettersModal dark={dark} resign={form.resign} lastWorkingDay={result.lastWorkingDay} onClose={() => setLetters(false)} />}
    </>
  );
}
