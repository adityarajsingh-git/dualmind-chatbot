import { useMemo, useState } from 'react';
import { MAX_FIELD, MAX_PICKED, buildCaseSheet, loadRaiseDraft, saveRaiseDraft, suggestWins, validateRaise } from '../utils/raiseCase';
import type { RaiseDraft } from '../utils/raiseCase';
import { loadWins } from '../utils/wins';
import { loadPayrollForm } from '../utils/payroll';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
  onOpenWins: () => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const btn = {padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600} as const;

/** Raise / promotion case: talking points and a manager email from the Wins log and a few figures. Only the typed fields are stored. */
export default function RaiseCaseModal({ dark, onClose, onOpenWins }: Props) {
  const [wins] = useState(loadWins);
  const [payroll] = useState(loadPayrollForm);
  const [draft, setDraft] = useState<RaiseDraft>(loadRaiseDraft);
  const [picked, setPicked] = useState<string[]>(() => suggestWins(wins));
  const [edit, setEdit] = useState<string | null>(null);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const errors = validateRaise(draft);
  const valid = Object.keys(errors).length === 0;
  const [touched, setTouched] = useState(false);
  const generated = useMemo(
    () => (valid ? buildCaseSheet(draft, wins.filter(w => picked.includes(w.id)), payroll) : ''),
    [valid, draft, wins, picked, payroll]);
  const text = edit ?? generated;
  const update = (patch: Partial<RaiseDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next); saveRaiseDraft(next); setEdit(null); setCopied(null);
  };
  const toggle = (id: string) => { setPicked(p => p.includes(id) ? p.filter(x => x !== id) : p.length >= MAX_PICKED ? p : [...p, id]); setEdit(null); setCopied(null); };
  const show = (k: string) => touched ? errors[k] : undefined;
  const input = (k: keyof RaiseDraft, label: string, placeholder: string, mode?: 'numeric') => (
    <label style={labelStyle}>{label}
      <input type="text" inputMode={mode} maxLength={k === 'current' || k === 'target' ? 14 : MAX_FIELD + 10} value={draft[k]} aria-invalid={!!show(k)}
        onChange={e => update({ [k]: e.target.value })} placeholder={placeholder} style={{...field, borderColor: show(k) ? '#dc2626' : '#d1d5db'}} />
      {show(k) && <span role="alert" style={errStyle}>{show(k)}</span>}
    </label>
  );

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Raise case" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Raise or promotion case</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Pick your best wins, add two figures, and get talking points plus an email asking your manager for a meeting. The figures you type are saved on this device; the sheet is not.</p>
        <div role="radiogroup" aria-label="Type of request" style={{display: 'flex', gap: '14px', marginBottom: '10px', fontSize: '14px'}}>
          {(['raise', 'promotion'] as const).map(k => (
            <label key={k}><input type="radio" name="raise-kind" checked={draft.kind === k} onChange={() => update({ kind: k })} /> {k === 'raise' ? 'Raise' : 'Promotion'}</label>
          ))}
        </div>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', marginBottom: '10px'}}>
          {input('current', 'Current yearly CTC (₹)', 'e.g. 900000', 'numeric')}
          {input('target', 'Yearly CTC you ask for (₹)', 'e.g. 1100000', 'numeric')}
          {input('role', 'Current role (optional)', 'e.g. Engineer')}
          {draft.kind === 'promotion' && input('newRole', 'Role you ask for', 'e.g. Senior Engineer')}
          {input('manager', 'Manager name (optional)', 'e.g. Mira')}
          {input('name', 'Your name (optional)', 'e.g. Asha')}
          {input('tenure', 'Time in the team (optional)', 'e.g. 2 years')}
        </div>

        <fieldset style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 12px', margin: '0 0 10px'}}>
          <legend style={{fontSize: '12px', fontWeight: 600, color: '#374151', padding: '0 4px'}}>Wins to lead with ({picked.length} of {MAX_PICKED} max)</legend>
          {wins.length === 0 ? (
            <div role="status" style={{fontSize: '13px', color: '#334155'}}>
              Your Wins log is empty. A case with named results is much stronger.
              <div><button type="button" onClick={onOpenWins} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '4px', fontSize: '13px'}}>Open Wins log</button></div>
            </div>
          ) : (
            <div style={{maxHeight: '140px', overflow: 'auto'}}>
              {wins.map(w => (
                <label key={w.id} style={{display: 'block', fontSize: '13px', padding: '2px 0'}}>
                  <input type="checkbox" checked={picked.includes(w.id)} disabled={!picked.includes(w.id) && picked.length >= MAX_PICKED} onChange={() => toggle(w.id)} /> {w.date}: {w.text}{w.impact ? ` (impact: ${w.impact})` : ''}
                </label>
              ))}
            </div>
          )}
        </fieldset>

        {!valid ? (
          <div role="status" style={{padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            Enter your current and target yearly CTC{draft.kind === 'promotion' ? ' and the role you want' : ''} to see the sheet.
            {!touched && <div><button type="button" onClick={() => setTouched(true)} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>What is missing?</button></div>}
          </div>
        ) : (
          <>
            <textarea aria-label="Case sheet text" value={text} rows={14} onChange={e => setEdit(e.target.value)}
              style={{width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', fontFamily: 'monospace', resize: 'vertical'}} />
            <div style={{display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center'}}>
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(text); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }} style={btn}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy'}</button>
              <button type="button" onClick={() => downloadText(`${draft.kind}-case.txt`, text)} style={{...btn, backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe'}}>⬇ Download .txt</button>
              {edit !== null && <button type="button" onClick={() => setEdit(null)} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}>Discard edits</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
