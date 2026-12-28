import { useState } from 'react';
import { APPLICATION_STAGES, INTERVIEW_MINUTES, MAX_INTERVIEW_WHERE, MAX_PRIVATE_NOTE, effectiveStage, interviewIcs, statusHistory, validateInterviewSlot, type Application, type InterviewSlot } from '../utils/applications';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
  onWithdraw: (ref: string) => void;
  onDemoStage: (ref: string, reset: boolean) => void;
  onNote: (ref: string, text: string) => void;
  onInterview: (ref: string, slot: InterviewSlot | null) => void;
}

const smallBtn = {padding: '3px 8px', backgroundColor: 'white', color: '#3730a3', border: '1px solid #c7d2fe', borderRadius: '6px', cursor: 'pointer', fontSize: '11px'} as const;
const fieldStyle = {display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '2px', padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit'} as const;

/** Preferred interview slot of one application: a local reminder with an .ics download. */
function InterviewSlotEditor({ app, onSave }: { app: Application; onSave: (slot: InterviewSlot | null) => void }) {
  const saved = app.interview;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<InterviewSlot>(saved ?? { start: '', minutes: 60, where: '' });
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const err = validateInterviewSlot(draft);
    setError(err);
    if (err) return;
    onSave(draft);
    setEditing(false);
  };
  const download = () => {
    const ics = interviewIcs(app);
    if (ics) downloadText(`interview-${app.ref}.ics`, ics, 'text/calendar;charset=utf-8');
  };
  if (!editing) {
    return (
      <div style={{fontSize: '12px', color: '#475569', marginBottom: '8px'}}>
        {saved ? (
          <div>
            <div>Interview slot: <b>{new Date(saved.start).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}</b> · {saved.minutes} min{saved.where ? ` · ${saved.where}` : ''}</div>
            <div style={{color: '#94a3b8', margin: '2px 0 4px'}}>Personal reminder only, not sent to the employer.</div>
            <div style={{display: 'flex', gap: '8px'}}>
              <button onClick={download} aria-label={`Add interview for ${app.jobTitle} to calendar`} style={smallBtn}>Add to calendar (.ics)</button>
              <button onClick={() => { setDraft(saved); setError(null); setEditing(true); }} aria-label={`Change interview slot of ${app.jobTitle}`} style={smallBtn}>Change</button>
              <button onClick={() => { onSave(null); setDraft({ start: '', minutes: 60, where: '' }); }} aria-label={`Clear interview slot of ${app.jobTitle}`} style={{...smallBtn, color: '#475569', border: '1px solid #d1d5db'}}>Clear</button>
            </div>
          </div>
        ) : (
          <button onClick={() => { setError(null); setEditing(true); }} aria-label={`Set interview slot for ${app.jobTitle}`} style={smallBtn}>Set interview slot</button>
        )}
      </div>
    );
  }
  return (
    <div role="group" aria-label={`Interview slot for ${app.jobTitle}`} style={{fontSize: '12px', color: '#475569', marginBottom: '8px', padding: '8px', backgroundColor: '#f8fafc', borderRadius: '8px'}}>
      <label style={{display: 'block', marginBottom: '6px'}}>Preferred date and time
        <input type="datetime-local" value={draft.start} onChange={(e) => setDraft({...draft, start: e.target.value})} style={fieldStyle} />
      </label>
      <label style={{display: 'block', marginBottom: '6px'}}>Duration
        <select value={draft.minutes} onChange={(e) => setDraft({...draft, minutes: Number(e.target.value)})} style={fieldStyle}>
          {INTERVIEW_MINUTES.map(m => <option key={m} value={m}>{m} minutes</option>)}
        </select>
      </label>
      <label style={{display: 'block', marginBottom: '6px'}}>Place or link (optional)
        <input type="text" value={draft.where} maxLength={MAX_INTERVIEW_WHERE} onChange={(e) => setDraft({...draft, where: e.target.value})} placeholder="e.g. Video call link, office" style={fieldStyle} />
      </label>
      {error && <div role="alert" style={{color: '#b91c1c', marginBottom: '6px'}}>{error}</div>}
      <div style={{display: 'flex', gap: '8px'}}>
        <button onClick={save} style={{...smallBtn, backgroundColor: '#4f46e5', color: 'white', border: 'none', fontWeight: 600}}>Save slot</button>
        <button onClick={() => { setEditing(false); setError(null); }} style={{...smallBtn, color: '#475569', border: '1px solid #d1d5db'}}>Cancel</button>
      </div>
    </div>
  );
}

export default function MyApplicationsModal({ dark, applications, onClose, onWithdraw, onDemoStage, onNote, onInterview }: Props) {
  const [withdrawRef, setWithdrawRef] = useState<string | null>(null);
  const [savedRef, setSavedRef] = useState<string | null>(null); // which note was just saved
  return (
      <div data-dm-modal role="dialog" aria-modal="true" aria-label="My applications" className={dark ? 'dm-dark-modal' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
      }}>
        <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
            <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>My applications</h2>
            <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
          </div>
          {applications.length === 0 ? (
            <p role="status" style={{color: '#64748b', fontSize: '14px'}}>You have no applications yet. Browse open roles to apply.</p>
          ) : applications.map((a) => (
            <div key={a.ref} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
              <div style={{fontWeight: 700, fontSize: '15px'}}>{a.jobTitle}</div>
              <div style={{fontSize: '12px', color: '#64748b', margin: '2px 0 8px'}}>{a.ref} · Submitted {new Date(a.appliedAt).toLocaleDateString()}</div>
              <ol aria-label={`Status: ${APPLICATION_STAGES[effectiveStage(a)]} (demo)`} style={{display: 'flex', gap: '6px', listStyle: 'none', padding: 0, margin: '0 0 4px', fontSize: '12px', flexWrap: 'wrap'}}>
                {APPLICATION_STAGES.map((stage, i) => {
                  const cur = effectiveStage(a);
                  return <li key={stage} aria-current={i === cur ? 'step' : undefined} style={{padding: '2px 8px', borderRadius: '999px', fontWeight: i === cur ? 700 : 400, backgroundColor: i < cur ? '#dcfce7' : i === cur ? '#e0e7ff' : '#f1f5f9', color: i < cur ? '#166534' : i === cur ? '#3730a3' : '#94a3b8'}}>{i < cur ? '✓ ' : ''}{stage}</li>;
                })}
              </ol>
              <div style={{fontSize: '11px', color: '#94a3b8', marginBottom: '6px'}}>
                {a.demoStage !== undefined ? 'Demo status set by you.' : 'Demo status simulated from the date.'} No real review happens in this app.
              </div>
              <div style={{display: 'flex', gap: '8px', marginBottom: '8px'}}>
                <button onClick={() => onDemoStage(a.ref, false)} disabled={effectiveStage(a) >= APPLICATION_STAGES.length - 1} aria-label={`Advance status of ${a.jobTitle} (demo)`} style={{padding: '3px 8px', backgroundColor: 'white', color: '#3730a3', border: '1px solid #c7d2fe', borderRadius: '6px', cursor: 'pointer', fontSize: '11px'}}>Advance (demo)</button>
                {a.demoStage !== undefined && <button onClick={() => onDemoStage(a.ref, true)} aria-label={`Reset status of ${a.jobTitle} to date-based`} style={{padding: '3px 8px', backgroundColor: 'white', color: '#475569', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', fontSize: '11px'}}>Reset</button>}
              </div>
              <ul aria-label={`Status history of ${a.jobTitle}`} style={{listStyle: 'none', padding: 0, margin: '0 0 8px', fontSize: '12px', color: '#475569'}}>
                {statusHistory(a).map((h, i) => <li key={i}>{h.label} · {new Date(h.at).toLocaleString()}{h.demo ? ' (demo)' : ''}</li>)}
              </ul>
              <InterviewSlotEditor app={a} onSave={(slot) => onInterview(a.ref, slot)} />
              <label style={{display: 'block', fontSize: '12px', color: '#475569', marginBottom: '8px'}}>
                Private note (only on this device)
                <textarea
                  key={a.privateNote ?? ''}
                  defaultValue={a.privateNote ?? ''}
                  maxLength={MAX_PRIVATE_NOTE}
                  rows={2}
                  placeholder="e.g. recruiter name, follow-up date"
                  onFocus={() => setSavedRef(null)}
                  onBlur={(e) => { if (e.target.value.trim() !== (a.privateNote ?? '')) { onNote(a.ref, e.target.value); setSavedRef(a.ref); } }}
                  style={{display: 'block', width: '100%', boxSizing: 'border-box', marginTop: '4px', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit', resize: 'vertical'}}
                />
                {savedRef === a.ref && <span role="status" style={{color: '#166534'}}>Note saved ✓</span>}
              </label>
              <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}>{a.name} · {a.email}</div>
              {withdrawRef === a.ref ? (
                <div style={{display: 'flex', gap: '8px', alignItems: 'center', fontSize: '13px'}}>
                  <span>Withdraw this application?</span>
                  <button onClick={() => { onWithdraw(a.ref); setWithdrawRef(null); }} style={{padding: '4px 10px', backgroundColor: '#dc2626', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Yes, withdraw</button>
                  <button onClick={() => setWithdrawRef(null)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#374151', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer', fontSize: '12px'}}>Keep</button>
                </div>
              ) : (
                <button onClick={() => setWithdrawRef(a.ref)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Withdraw</button>
              )}
            </div>
          ))}
        </div>
      </div>
  );
}
