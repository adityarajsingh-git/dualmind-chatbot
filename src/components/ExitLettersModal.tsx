import { useMemo, useState } from 'react';
import { MAX_FIELD, MAX_REASON, handoverTemplate, resignationLetter, validateLetterInput } from '../utils/exitLetters';
import type { LetterInput } from '../utils/exitLetters';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  resign: string;
  lastWorkingDay: string;
  onClose: () => void;
}

type Tab = 'resignation' | 'handover';
const TABS: { key: Tab; label: string; file: string }[] = [
  { key: 'resignation', label: 'Resignation letter', file: 'resignation-letter.txt' },
  { key: 'handover', label: 'Handover note', file: 'handover-note.txt' },
];
const inputStyle = (err?: string) => ({width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const);

export default function ExitLettersModal({ dark, resign, lastWorkingDay, onClose }: Props) {
  const [f, setF] = useState({ name: '', role: '', manager: '', reason: '' });
  const [tab, setTab] = useState<Tab>('resignation');
  const [edits, setEdits] = useState<Partial<Record<Tab, string>>>({});
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const input: LetterInput = { ...f, resign, lastWorkingDay };
  const errors = validateLetterInput(input);
  const ready = Object.keys(errors).length === 0;
  const generated = useMemo(() => !ready ? '' : tab === 'resignation' ? resignationLetter(input) : handoverTemplate(input),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, tab, f, resign, lastWorkingDay]);
  const text = edits[tab] ?? generated;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF(p => ({ ...p, [k]: e.target.value })); setEdits({}); };
  const fields: { key: keyof typeof f; label: string; max: number; req?: boolean }[] = [
    { key: 'name', label: 'Your name', max: MAX_FIELD, req: true },
    { key: 'role', label: 'Your role (optional)', max: MAX_FIELD },
    { key: 'manager', label: 'Manager’s name (optional)', max: MAX_FIELD },
    { key: 'reason', label: 'Reason, one line (optional)', max: MAX_REASON },
  ];
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Exit letters" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10001
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Exit letters</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Drafts built from your exit plan. Edit the text, then copy or download it. Nothing is stored or sent; check your company’s resignation process before you submit.</p>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '12px'}}>
          {fields.map(x => (
            <label key={x.key} style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>
              {x.label}
              <input type="text" value={f[x.key]} maxLength={x.max + 20} aria-invalid={!!errors[x.key] && (x.key !== 'name' || f.name.length > 0)} onChange={set(x.key)} style={inputStyle(x.key === 'name' && !f.name ? undefined : errors[x.key])} />
              {errors[x.key] && (x.key !== 'name' || f.name.length > 0) && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors[x.key]}</span>}
            </label>
          ))}
        </div>
        <div role="tablist" aria-label="Letter type" style={{display: 'flex', gap: '6px', marginBottom: '8px'}}>
          {TABS.map(t => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              style={{padding: '6px 12px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: tab === t.key ? '#4f46e5' : 'white', color: tab === t.key ? 'white' : '#4f46e5'}}>{t.label}</button>
          ))}
        </div>
        {!ready ? (
          <p role="status" style={{margin: 0, padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>Enter your name to generate the draft.</p>
        ) : (
          <>
            <textarea aria-label={TABS.find(t => t.key === tab)!.label} value={text} rows={14} onChange={e => setEdits(p => ({ ...p, [tab]: e.target.value }))}
              style={{width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', fontFamily: 'monospace', resize: 'vertical'}} />
            <div style={{display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap'}}>
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(text); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }} style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy'}</button>
              <button type="button" onClick={() => downloadText(TABS.find(t => t.key === tab)!.file, text, 'text/plain;charset=utf-8')}
                style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Download .txt</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
