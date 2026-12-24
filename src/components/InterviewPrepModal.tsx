import { useState } from 'react';
import { jobRoles } from '../data/mockData';
import type { Application } from '../utils/applications';
import {
  prepQuestions, countQuestions, prepJobs, togglePrepared, loadPrepProgress, savePrepProgress,
  type PrepProgress,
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
  const job = options.find((o) => o.job.id === jobId)?.job;
  const sections = job ? prepQuestions(job) : [];
  const total = countQuestions(sections);
  const done = progress[jobId]?.length ?? 0;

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
          Practice questions built from the role&apos;s requirements. Tick a question once you have a good answer ready; ticks stay on this device.
        </p>
        <label htmlFor="prep-role" style={{display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px'}}>Role</label>
        <select
          id="prep-role"
          value={jobId}
          onChange={(e) => setJobId(e.target.value)}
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
                  <label key={q.id} style={{display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '6px 0', fontSize: '14px', color: '#1f2937', cursor: 'pointer'}}>
                    <input
                      type="checkbox"
                      checked={progress[jobId]?.includes(q.id) ?? false}
                      onChange={() => update(togglePrepared(progress, jobId, q.id))}
                      style={{marginTop: '3px'}}
                    />
                    <span>{q.text}</span>
                  </label>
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
          </>
        ) : (
          <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No open roles to prepare for right now.</p>
        )}
      </div>
    </div>
  );
}
