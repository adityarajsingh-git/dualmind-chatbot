import { useMemo, useState } from 'react';
import { MAX_GOALS, availableSections, buildReviewPack } from '../utils/reviewPack';
import type { PackSections } from '../utils/reviewPack';
import { loadWins, quarterLabel, quartersIn } from '../utils/wins';
import { loadProbationForm } from '../utils/probation';
import { loadHandover } from '../utils/handover';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
  onOpenWins: () => void;
}

const btn = {padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600} as const;
const SECTIONS: { key: keyof PackSections; label: string; empty: string }[] = [
  { key: 'wins', label: 'Achievements from the Wins log', empty: 'no wins in this period' },
  { key: 'probation', label: 'Probation checkpoints', empty: 'set your joining date in the Probation tracker' },
  { key: 'handover', label: 'Completed handover tasks', empty: 'no handover task is done yet' },
];

/** One self-review document built from the Wins log, Probation tracker and Handover tracker. Nothing new is stored. */
export default function ReviewPackModal({ dark, onClose, onOpenWins }: Props) {
  const [data] = useState(() => ({ wins: loadWins(), probation: loadProbationForm(), handover: loadHandover() }));
  const [quarter, setQuarter] = useState('');
  const [off, setOff] = useState<Partial<Record<keyof PackSections, boolean>>>({});
  const [goals, setGoals] = useState('');
  const [edit, setEdit] = useState<string | null>(null);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const quarters = quartersIn(data.wins);
  const q = quarters.includes(quarter) ? quarter : '';
  const avail = availableSections({ ...data, quarter: q });
  const sections: PackSections = { wins: !off.wins, probation: !off.probation, handover: !off.handover };
  const generated = useMemo(() => buildReviewPack({ ...data, quarter: q, goals, sections }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, q, goals, off]);
  const text = edit ?? generated;
  const change = (fn: () => void) => { fn(); setEdit(null); setCopied(null); };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Review pack" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Review pack</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Gathers what you already logged into one self-review document for appraisal time. Edit the text, then copy or download it. Nothing new is stored.</p>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Period
          <select value={q} onChange={e => change(() => setQuarter(e.target.value))} style={{display: 'block', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', marginTop: '3px', marginBottom: '10px'}}>
            <option value="">All time</option>
            {quarters.map(x => <option key={x} value={x}>{quarterLabel(x)}</option>)}
          </select>
        </label>
        <fieldset style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 12px', margin: '0 0 10px'}}>
          <legend style={{fontSize: '12px', fontWeight: 600, color: '#374151', padding: '0 4px'}}>Include</legend>
          {SECTIONS.map(s => (
            <label key={s.key} style={{display: 'block', fontSize: '13px', color: avail[s.key] ? '#1e293b' : '#94a3b8', padding: '2px 0'}}>
              <input type="checkbox" disabled={!avail[s.key]} checked={avail[s.key] && sections[s.key]} onChange={e => change(() => setOff(p => ({ ...p, [s.key]: !e.target.checked })))} /> {s.label}
              {!avail[s.key] && <span style={{fontSize: '11px'}}> ({s.empty})</span>}
            </label>
          ))}
        </fieldset>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Goals for the next period (optional)
          <textarea value={goals} maxLength={MAX_GOALS} rows={2} onChange={e => change(() => setGoals(e.target.value))}
            style={{width: '100%', boxSizing: 'border-box', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', marginTop: '3px', marginBottom: '10px', resize: 'vertical'}} />
        </label>
        {!generated && edit === null ? (
          <div role="status" style={{padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            Nothing to put in the pack yet. Log a few achievements first, or set your probation dates or handover tasks.
            <div><button type="button" onClick={onOpenWins} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>Open Wins log</button></div>
          </div>
        ) : (
          <>
            <textarea aria-label="Review pack text" value={text} rows={14} onChange={e => setEdit(e.target.value)}
              style={{width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', fontFamily: 'monospace', resize: 'vertical'}} />
            <div style={{display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center'}}>
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(text); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }} style={btn}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy'}</button>
              <button type="button" onClick={() => downloadText(`review-pack${q ? `-${q}` : ''}.txt`, text)} style={{...btn, backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe'}}>⬇ Download .txt</button>
              {edit !== null && <button type="button" onClick={() => setEdit(null)} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}>Discard edits</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
