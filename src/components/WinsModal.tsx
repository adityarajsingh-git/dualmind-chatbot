import { useState } from 'react';
import { MAX_WIN_TEXT, addWin, buildSummary, filterByQuarter, loadWins, quarterLabel, quartersIn, removeWin, saveWins, validateWin } from '../utils/wins';
import type { Win, WinDraft } from '../utils/wins';
import { toIso } from '../utils/leaveRequests';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const linkBtn = {background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'} as const;

export default function WinsModal({ dark, onClose }: Props) {
  const today = toIso(new Date());
  const [list, setList] = useState<Win[]>(loadWins);
  const [draft, setDraft] = useState<WinDraft>({ date: today, text: '', impact: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [quarter, setQuarter] = useState('');
  const [note, setNote] = useState('');
  const update = (patch: Partial<WinDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setNote(''); };
  const commit = (next: Win[]) => { setList(next); saveWins(next); };
  const quarters = quartersIn(list);
  const shownQuarter = quarters.includes(quarter) ? quarter : '';
  const shown = filterByQuarter(list, shownQuarter);
  const summary = buildSummary(shown, shownQuarter);

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Wins log" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Wins log</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Jot down what you achieved while you remember it, then turn it into self-review notes at appraisal time. Saved on this device only (up to 200 entries).</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateWin(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addWin(list, draft));
          setNote('Win saved.');
          setDraft({ date: draft.date, text: '', impact: '' });
        }}>
          <div style={{display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '10px'}}>
            <label style={labelStyle}>Date
              <input type="date" value={draft.date} max={today} aria-invalid={!!errors.date} onChange={e => update({ date: e.target.value })} style={{...field, borderColor: errors.date ? '#dc2626' : '#d1d5db'}}/>
              {errors.date && <span role="alert" style={errStyle}>{errors.date}</span>}
            </label>
            <label style={labelStyle}>What did you do?
              <input type="text" maxLength={MAX_WIN_TEXT + 50} value={draft.text} aria-invalid={!!errors.text} onChange={e => update({ text: e.target.value })} placeholder="e.g. Led the payroll migration" style={{...field, borderColor: errors.text ? '#dc2626' : '#d1d5db'}}/>
              {errors.text && <span role="alert" style={errStyle}>{errors.text}</span>}
            </label>
            <label style={labelStyle}>Impact (optional)
              <input type="text" maxLength={MAX_WIN_TEXT + 50} value={draft.impact} aria-invalid={!!errors.impact} onChange={e => update({ impact: e.target.value })} placeholder="e.g. Cut month-end work from 3 days to 1" style={{...field, borderColor: errors.impact ? '#dc2626' : '#d1d5db'}}/>
              {errors.impact && <span role="alert" style={errStyle}>{errors.impact}</span>}
            </label>
          </div>
          <button type="submit" style={{padding: '8px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '14px'}}>Add win</button>
          {note && <span role="status" style={{marginLeft: '10px', fontSize: '13px', color: '#047857'}}>{note}</span>}
        </form>

        <div style={{borderTop: '1px solid #e2e8f0', marginTop: '16px', paddingTop: '14px'}}>
          {list.length === 0 ? (
            <p role="status" style={{fontSize: '13px', color: '#64748b', margin: 0}}>No wins yet. Add your first one above; small ones count too.</p>
          ) : (
            <>
              <label style={labelStyle}>Period
                <select value={shownQuarter} onChange={e => setQuarter(e.target.value)} style={{...field, marginBottom: '10px'}}>
                  <option value="">All time</option>
                  {quarters.map(q => <option key={q} value={q}>{quarterLabel(q)}</option>)}
                </select>
              </label>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
                {shown.map(w => (
                  <li key={w.id} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
                    <div><strong>{w.text}</strong>{w.impact && <div>Impact: {w.impact}</div>}<div style={{color: '#64748b'}}>{w.date}</div></div>
                    <button type="button" aria-label={`Delete win: ${w.text}`} onClick={() => commit(removeWin(list, w.id))} style={{...linkBtn, color: '#b91c1c', alignSelf: 'flex-start'}}>Delete</button>
                  </li>
                ))}
              </ul>
              <div style={{display: 'flex', gap: '14px', marginTop: '12px'}}>
                <button type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(summary); setNote('Summary copied.'); } catch { setNote('Could not copy. Use Download instead.'); }
                }} style={linkBtn}>Copy self-review summary</button>
                <button type="button" onClick={() => downloadText(`self-review-${shownQuarter || 'all'}.txt`, summary, 'text/plain;charset=utf-8')} style={linkBtn}>Download .txt</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
