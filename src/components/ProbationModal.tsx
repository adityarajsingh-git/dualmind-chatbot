import { useState } from 'react';
import { PROBATION_STEPS, calculateProbation, defaultProbationForm, loadProbationForm, probationProgress, probationSummary, saveProbationForm, validateProbationForm } from '../utils/probation';
import type { ProbationForm } from '../utils/probation';
import { daysUntil, untilLabel } from '../utils/holidays';
import { parseDate } from '../utils/leaveRequests';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const inputStyle = (err?: string) => ({width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const);
const linkBtn = {background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '12px'} as const;
const longDate = (iso: string) => parseDate(iso)!.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function ProbationModal({ dark, onClose, onAsk }: Props) {
  const [form, setForm] = useState<ProbationForm>(loadProbationForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [calculated, setCalculated] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const update = (patch: Partial<ProbationForm>, recalc = true) => {
    setForm(prev => { const next = { ...prev, ...patch }; saveProbationForm(next); return next; });
    if (recalc) setCalculated(false);
  };
  const result = calculated && Object.keys(validateProbationForm(form)).length === 0 ? calculateProbation(form) : null;
  const { done, total } = probationProgress(form.done);
  const toggle = (id: string) => update({ done: form.done.includes(id) ? form.done.filter(x => x !== id) : [...form.done, id] }, false);
  const headline = !result ? '' : result.phase === 'upcoming' ? `Your probation starts ${untilLabel(daysUntil(form.join)).toLowerCase()}`
    : result.phase === 'ended' ? 'Your probation period has ended' : `${result.daysLeft} ${result.daysLeft === 1 ? 'day' : 'days'} to confirmation`;

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Probation tracker" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <form noValidate onSubmit={e => { e.preventDefault(); const errs = validateProbationForm(form); setErrors(errs); setCalculated(Object.keys(errs).length === 0); }}
        style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Probation tracker</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Enter your joining date and probation length to see your confirmation date and the checkpoints on the way. Your offer letter has the official terms; extensions are not tracked here. Inputs stay on this device.</p>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginBottom: '12px'}}>
          <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Joining date
            <input type="date" value={form.join} aria-invalid={!!errors.join} onChange={e => update({ join: e.target.value })} style={inputStyle(errors.join)} />
            {errors.join && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors.join}</span>}
          </label>
          <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Probation (months)
            <input type="text" inputMode="numeric" value={form.months} aria-invalid={!!errors.months} onChange={e => update({ months: e.target.value })} style={inputStyle(errors.months)} />
            {errors.months && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors.months}</span>}
          </label>
        </div>
        <div style={{display: 'flex', gap: '8px'}}>
          <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Show my timeline</button>
          <button type="button" onClick={() => { setForm(defaultProbationForm()); saveProbationForm(defaultProbationForm()); setErrors({}); setCalculated(false); }}
            style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reset</button>
        </div>

        <div role="status">
          {result && (
            <div style={{marginTop: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', color: '#334155'}}>
              <div style={{fontWeight: 700, color: '#1e293b'}}>Confirmation date: {longDate(result.confirmation)}</div>
              <div>{headline}</div>
              <div role="progressbar" aria-label="Probation progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.percent} style={{height: '8px', background: '#e2e8f0', borderRadius: '4px', margin: '8px 0 2px', overflow: 'hidden'}}>
                <div style={{width: `${result.percent}%`, height: '100%', background: '#4f46e5'}} />
              </div>
              <div style={{fontSize: '12px', color: '#64748b'}}>{result.percent}% of {result.totalDays} days</div>
              <ul style={{listStyle: 'none', padding: 0, margin: '8px 0 0'}}>
                {result.milestones.map(m => {
                  const d = daysUntil(m.date);
                  return (
                    <li key={m.id} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '3px 0', color: d < 0 ? '#94a3b8' : '#334155'}}>
                      <span>{d < 0 ? '✓' : '•'} {m.label}</span>
                      <span>{longDate(m.date)}{d >= 0 ? ` · ${untilLabel(d).toLowerCase()}` : ''}</span>
                    </li>
                  );
                })}
              </ul>
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(probationSummary(result)); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }} style={{...linkBtn, marginTop: '6px', fontSize: '13px', color: copied === 'fail' ? '#dc2626' : '#4f46e5'}}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy dates'}</button>
              <div style={{fontSize: '12px', color: '#64748b', marginTop: '4px'}}>These dates also appear in My overview and its calendar download.</div>
            </div>
          )}
        </div>

        <fieldset style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '8px 12px', margin: '14px 0 0'}}>
          <legend style={{fontSize: '13px', fontWeight: 700, padding: '0 6px', color: '#334155'}}>Probation checklist ({done} of {total})</legend>
          {PROBATION_STEPS.map(s => (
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
  );
}
