import { useState } from 'react';
import type { ExtractedResume } from '../utils/resumeParser';
import { matchJobDescription, MAX_JD_CHARS, type JdMatch } from '../utils/jdMatch';

interface Props {
  dark: boolean;
  resume: ExtractedResume | null;
  onClose: () => void;
  onUploadResume: () => void;
}

const chip = (bg: string, fg: string) => ({ padding: '2px 8px', borderRadius: '999px', fontSize: '12px', backgroundColor: bg, color: fg } as const);

export default function JobMatchModal({ dark, resume, onClose, onUploadResume }: Props) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<JdMatch | null>(null);
  const [error, setError] = useState('');

  const run = () => {
    if (!resume) return;
    if (text.trim().length < 20) { setError('Paste a longer job description (at least a couple of lines).'); setResult(null); return; }
    setError('');
    setResult(matchJobDescription(resume, text));
  };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Match a job description" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Match a job description</h2>
          <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        {!resume ? (
          <div role="status" style={{fontSize: '14px', color: '#475569'}}>
            <p style={{marginTop: 0}}>Upload your resume first, then paste a job description to see how well you match it.</p>
            <button onClick={onUploadResume} style={{padding: '8px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600}}>Upload resume</button>
          </div>
        ) : (
          <>
            <label htmlFor="dm-jd" style={{fontSize: '13px', fontWeight: 600, color: '#374151'}}>Paste the job description</label>
            <textarea id="dm-jd" value={text} maxLength={MAX_JD_CHARS} rows={7} onChange={e => { setText(e.target.value); setResult(null); }}
              style={{width: '100%', boxSizing: 'border-box', marginTop: '6px', padding: '10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', resize: 'vertical'}} />
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 12px'}}>
              <span style={{fontSize: '12px', color: '#94a3b8'}}>{text.length}/{MAX_JD_CHARS} · matched against {resume.name || 'your resume'}</span>
              <button onClick={run} style={{padding: '8px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600}}>Check match</button>
            </div>
            {error && <p role="alert" style={{color: '#dc2626', fontSize: '13px', margin: '0 0 8px'}}>{error}</p>}
            {result && (
              <div role="status" style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', backgroundColor: '#f8fafc', fontSize: '13px', color: '#334155'}}>
                {result.score === null ? (
                  <p style={{margin: 0}}>No skills we recognise were found in this description, so a match score can't be calculated. Try pasting the requirements as short bullet points under a &quot;Requirements:&quot; heading.</p>
                ) : (
                  <>
                    <div style={{fontWeight: 700, fontSize: '16px', color: '#1e293b', marginBottom: '8px'}}>{result.score}% match</div>
                    <div style={{marginBottom: '6px'}}>You have: {result.covered.length ? <span style={{display: 'inline-flex', gap: '4px', flexWrap: 'wrap'}}>{result.covered.map(s => <span key={s} style={chip('#dcfce7', '#166534')}>✓ {s}</span>)}</span> : 'none of the listed skills'}</div>
                    <div style={{marginBottom: '6px'}}>To build: {result.gaps.length ? <span style={{display: 'inline-flex', gap: '4px', flexWrap: 'wrap'}}>{result.gaps.map(s => <span key={s} style={chip('#fef3c7', '#92400e')}>{s}</span>)}</span> : 'nothing, all listed skills covered'}</div>
                    <div>{result.requiredYears === null ? 'The description does not state years of experience.' : result.experienceOk
                      ? `Experience: ${resume.experience} yr meets the ${result.requiredYears} yr asked.`
                      : `Experience: ${resume.experience} yr is short of the ${result.requiredYears} yr asked.`}</div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
