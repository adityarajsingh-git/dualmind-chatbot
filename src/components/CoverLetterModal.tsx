import { useMemo, useState } from 'react';
import { jobRoles } from '../data/mockData';
import type { Application } from '../utils/applications';
import { prepJobs } from '../utils/interviewPrep';
import { MAX_FIELD, coverLetter, validateCoverLetterInput } from '../utils/coverLetter';
import type { ExtractedResume } from '../utils/resumeParser';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  resume: ExtractedResume | null;
  applications: Application[];
  onClose: () => void;
  onUploadResume: () => void;
}

const inputStyle = (err?: string) => ({width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const);
const btn = (primary: boolean) => ({padding: '8px 18px', backgroundColor: primary ? '#4f46e5' : 'white', color: primary ? 'white' : '#4f46e5', border: primary ? 'none' : '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600} as const);

export default function CoverLetterModal({ dark, resume, applications, onClose, onUploadResume }: Props) {
  const options = prepJobs(jobRoles, applications);
  const [jobId, setJobId] = useState(options[0]?.job.id ?? '');
  const [f, setF] = useState({ name: resume?.name ?? '', company: '', hiringManager: '' });
  const [edit, setEdit] = useState<string | null>(null);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const job = options.find(o => o.job.id === jobId)?.job;
  const errors = validateCoverLetterInput(f);
  const ready = !!job && Object.keys(errors).length === 0;
  const generated = useMemo(() => ready ? coverLetter(f, job!, resume) : '', [ready, f, job, resume]);
  const text = edit ?? generated;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF(p => ({ ...p, [k]: e.target.value })); setEdit(null); };
  const fields: { key: keyof typeof f; label: string }[] = [
    { key: 'name', label: 'Your name' },
    { key: 'company', label: 'Company (optional)' },
    { key: 'hiringManager', label: 'Hiring manager (optional)' },
  ];
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Cover letter" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Cover letter</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>A short draft for one role, built from your analysed resume. Edit it, then copy or download. Nothing is stored or sent.</p>
        {!resume && (
          <p role="status" style={{margin: '0 0 12px', padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            No resume analysed yet, so the draft stays generic.{' '}
            <button type="button" onClick={onUploadResume} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'}}>Upload resume</button>
          </p>
        )}
        <label htmlFor="cl-role" style={{display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151'}}>Role</label>
        <select id="cl-role" value={jobId} onChange={e => { setJobId(e.target.value); setEdit(null); }} style={{...inputStyle(), marginBottom: '10px'}}>
          {options.map(o => <option key={o.job.id} value={o.job.id}>{o.job.title}{o.applied ? ' (applied)' : ''}</option>)}
        </select>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '12px'}}>
          {fields.map(x => (
            <label key={x.key} style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>
              {x.label}
              <input type="text" value={f[x.key]} maxLength={MAX_FIELD + 20} aria-invalid={!!errors[x.key] && (x.key !== 'name' || f.name.length > 0)} onChange={set(x.key)} style={inputStyle(x.key === 'name' && !f.name ? undefined : errors[x.key])} />
              {errors[x.key] && (x.key !== 'name' || f.name.length > 0) && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{errors[x.key]}</span>}
            </label>
          ))}
        </div>
        {!ready ? (
          <p role="status" style={{margin: 0, padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>Enter your name to generate the draft.</p>
        ) : (
          <>
            <textarea aria-label="Cover letter text" value={text} rows={14} onChange={e => setEdit(e.target.value)}
              style={{width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', fontFamily: 'monospace', resize: 'vertical'}} />
            <div style={{display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap'}}>
              <button type="button" style={btn(true)} onClick={async () => {
                try { await navigator.clipboard.writeText(text); setCopied('ok'); } catch { setCopied('fail'); }
                setTimeout(() => setCopied(null), 1500);
              }}>{copied === 'ok' ? 'Copied ✓' : copied === 'fail' ? 'Copy failed' : 'Copy'}</button>
              <button type="button" style={btn(false)} onClick={() => downloadText('cover-letter.txt', text, 'text/plain;charset=utf-8')}>Download .txt</button>
              {edit !== null && <button type="button" style={btn(false)} onClick={() => setEdit(null)}>Reset to draft</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
