import { useState } from 'react';
import { downloadText } from '../utils/exportFile';
import { jobRoles } from '../data/mockData';
import type { Application } from '../utils/applications';
import {
  prepQuestions, countQuestions, prepJobs, togglePrepared, loadPrepProgress, savePrepProgress,
  loadPrepNotes, savePrepNotes, setNote, cheatSheet, MAX_NOTE, STAR_HINT,
  type PrepProgress, type PrepNotes,
} from '../utils/interviewPrep';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
}

export default function InterviewPrepModal({ dark, applications, onClose }: Props) {
  const options = prepJobs(jobRoles, applications);
  const [jobId, setJobId] = useState(options[0]?.job.id ?? '');
  const [progress, setProgress] = useState<PrepProgress>(loadPrepProgress);
  const [notes, setNotes] = useState<PrepNotes>(loadPrepNotes);
  const [open, setOpen] = useState<string | null>(null); // question whose notes box is open
  const [msg, setMsg] = useState('');
  const job = options.find((o) => o.job.id === jobId)?.job;
  const sections = job ? prepQuestions(job) : [];
  const total = countQuestions(sections);
  const done = progress[jobId]?.length ?? 0;

  const jobNotes = notes[jobId] ?? {};
  const sheet = job ? cheatSheet(job, sections, progress[jobId] ?? [], jobNotes) : '';
  const saveNote = (qid: string, text: string) => { const n = setNote(notes, jobId, qid, text); setNotes(n); savePrepNotes(n); setMsg(''); };
  const update = (next: PrepProgress) => { setProgress(next); savePrepProgress(next); };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Interview prep" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Interview prep</h2>
          <button aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>
          Practice questions built from the role&apos;s requirements. Tick a question once you have a good answer ready, and jot down your own answer notes. Ticks and notes stay on this device.
        </p>
        <label htmlFor="prep-role" style={{display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px'}}>Role</label>
        <select
          id="prep-role"
          value={jobId}
          onChange={(e) => { setJobId(e.target.value); setOpen(null); setMsg(''); }}
          style={{width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', marginBottom: '12px', boxSizing: 'border-box'}}
        >
          {options.map(({ job: j, applied }) => (
            <option key={j.id} value={j.id}>{j.title}{applied ? ' (applied)' : ''}</option>
          ))}
        </select>
        {job ? (
          <>
            <div role="status" style={{fontSize: '13px', fontWeight: 600, color: done === total ? '#047857' : '#4338ca', marginBottom: '10px'}}>
              {done === total ? `All ${total} questions prepared ✓` : `${done} of ${total} prepared`}
            </div>
            {sections.map((s) => (
              <fieldset key={s.title} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '8px 12px', margin: '0 0 10px'}}>
                <legend style={{fontSize: '13px', fontWeight: 700, padding: '0 6px', color: '#334155'}}>{s.title}</legend>
                {s.questions.map((q) => (
                  <div key={q.id} style={{padding: '6px 0'}}>
                    <label style={{display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '14px', color: '#1f2937', cursor: 'pointer'}}>
                      <input
                        type="checkbox"
                        checked={progress[jobId]?.includes(q.id) ?? false}
                        onChange={() => update(togglePrepared(progress, jobId, q.id))}
                        style={{marginTop: '3px'}}
                      />
                      <span>{q.text}</span>
                    </label>
                    <button
                      type="button"
                      aria-expanded={open === q.id}
                      aria-label={`${jobNotes[q.id] ? 'Edit' : 'Add'} notes: ${q.text}`}
                      onClick={() => setOpen(open === q.id ? null : q.id)}
                      style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: '2px 0 0 24px', fontSize: '12px'}}
                    >
                      {jobNotes[q.id] ? '✎ Edit notes' : '+ Add notes'}
                    </button>
                    {open === q.id && (
                      <div style={{margin: '4px 0 0 24px'}}>
                        <textarea
                          aria-label={`Your answer notes: ${q.text}`}
                          value={jobNotes[q.id] ?? ''}
                          maxLength={MAX_NOTE}
                          rows={5}
                          placeholder={STAR_HINT}
                          onChange={(e) => saveNote(q.id, e.target.value)}
                          style={{width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical'}}
                        />
                        <div style={{fontSize: '11px', color: '#64748b'}}>{(jobNotes[q.id] ?? '').length} / {MAX_NOTE}</div>
                      </div>
                    )}
                  </div>
                ))}
              </fieldset>
            ))}
            <button
              onClick={() => update({ ...progress, [jobId]: [] })}
              disabled={done === 0}
              style={{padding: '8px 14px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: done === 0 ? 'default' : 'pointer', fontSize: '13px', fontWeight: 600, opacity: done === 0 ? 0.5 : 1}}
            >
              Reset this role
            </button>
            <span style={{fontSize: '12px', color: '#64748b', marginLeft: '8px'}}>(clears ticks, keeps notes)</span>
            <div style={{display: 'flex', gap: '14px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap'}}>
              <button type="button" disabled={!sheet} onClick={async () => {
                try { await navigator.clipboard.writeText(sheet); setMsg('Cheat sheet copied.'); } catch { setMsg('Could not copy. Use Download instead.'); }
              }} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: sheet ? 'pointer' : 'default', fontWeight: 600, padding: 0, fontSize: '13px', opacity: sheet ? 1 : 0.5}}>Copy cheat sheet</button>
              <button type="button" disabled={!sheet} onClick={() => downloadText(`interview-cheat-sheet-${job.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`, sheet, 'text/plain;charset=utf-8')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: sheet ? 'pointer' : 'default', fontWeight: 600, padding: 0, fontSize: '13px', opacity: sheet ? 1 : 0.5}}>Download .txt</button>
              <span aria-live="polite" style={{fontSize: '13px', color: '#047857'}}>{msg || (sheet ? '' : 'Add notes or tick a question to build a cheat sheet.')}</span>
            </div>
          </>
        ) : (
          <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No open roles to prepare for right now.</p>
        )}
      </div>
    </div>
  );
}
