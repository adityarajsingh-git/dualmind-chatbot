import { useState } from 'react';
import { MAX_REFEREES, REFEREE_STATUSES, STATUS_LABEL, addReferee, agreedList, emptyRefereeDraft, loadReferees, removeReferee, requestDraft, saveReferees, setRefereeStatus, summary, validateReferee } from '../utils/referees';
import type { Referee, RefereeDraft, RefereeStatus } from '../utils/referees';
import type { Application } from '../utils/applications';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const linkBtn = {background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'} as const;
const STATUS_COLOR: Record<RefereeStatus, string> = { 'to-ask': '#475569', asked: '#b45309', agreed: '#047857', declined: '#b91c1c' };

export default function RefereesModal({ dark, applications, onClose }: Props) {
  const [list, setList] = useState<Referee[]>(loadReferees);
  const [draft, setDraft] = useState<RefereeDraft>(emptyRefereeDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [yourName, setYourName] = useState(applications[0]?.name ?? '');
  const [drafting, setDrafting] = useState<string | null>(null); // referee id whose request is shown
  const [text, setText] = useState('');
  const update = (patch: Partial<RefereeDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setNote(''); };
  const commit = (next: Referee[]) => { setList(next); saveReferees(next); };
  const full = list.length >= MAX_REFEREES;
  const counts = summary(list);
  const agreed = agreedList(list);
  const roleOf = (r: Referee) => applications.find(a => a.ref === r.applicationRef)?.jobTitle ?? '';
  const copy = async (value: string, ok: string) => {
    try { await navigator.clipboard.writeText(value); setNote(ok); } catch { setNote('Could not copy. Select the text and copy it by hand.'); }
  };
  const input = (key: keyof RefereeDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={labelStyle}>{label}
      <input value={draft[key]} aria-invalid={!!errors[key]} onChange={e => update({ [key]: e.target.value })} style={{...field, borderColor: errors[key] ? '#dc2626' : '#d1d5db'}} {...props}/>
      {errors[key] && <span role="alert" style={errStyle}>{errors[key]}</span>}
    </label>
  );

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Referees" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Referees</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Keep track of who you asked to be a reference and what they said, and draft a polite request. Saved on this device only; nothing is sent to anyone.</p>

        <form noValidate onSubmit={e => {
          e.preventDefault();
          if (full) return;
          const errs = validateReferee(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addReferee(list, draft));
          setNote(`Added ${draft.name.trim()}.`);
          setDraft({ ...emptyRefereeDraft(), applicationRef: draft.applicationRef });
        }}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '10px'}}>
            {input('name', 'Name', { maxLength: 80 })}
            {input('relationship', 'How they know your work', { maxLength: 80, placeholder: 'e.g. Former manager at Acme' })}
            {input('contact', 'Email or phone (optional)', { maxLength: 80 })}
            <label style={labelStyle}>For application
              <select value={draft.applicationRef} onChange={e => update({ applicationRef: e.target.value })} style={field}>
                <option value="">Any application</option>
                {applications.map(a => <option key={a.ref} value={a.ref}>{a.jobTitle}</option>)}
              </select>
            </label>
          </div>
          <button type="submit" disabled={full} style={{padding: '8px 14px', backgroundColor: full ? '#a5b4fc' : '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: full ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '14px'}}>Add referee</button>
          {full && <span style={{marginLeft: '10px', fontSize: '12px', color: '#64748b'}}>List is full. Remove someone to add another.</span>}
        </form>
        <div role="status" style={{fontSize: '13px', color: '#047857', minHeight: '18px', marginTop: '6px'}}>{note}</div>

        <div style={{borderTop: '1px solid #e2e8f0', marginTop: '10px', paddingTop: '14px'}}>
          {list.length === 0 ? (
            <p style={{fontSize: '13px', color: '#64748b', margin: 0}}>No referees yet. Add two or three people who can speak to your work, then ask them before you list them on an application.</p>
          ) : (
            <>
              <p style={{margin: '0 0 10px', fontSize: '13px', fontWeight: 600, color: '#334155'}}>
                {counts.agreed} agreed · {counts.waiting} waiting · {counts.toAsk} to ask{counts.declined ? ` · ${counts.declined} declined` : ''}
              </p>
              <label style={labelStyle}>Your name (for the request sign-off)
                <input value={yourName} maxLength={60} onChange={e => { setYourName(e.target.value); setDrafting(null); }} style={{...field, marginBottom: '10px'}}/>
              </label>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
                {list.map(r => (
                  <li key={r.id} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px'}}>
                      <div>
                        <strong>{r.name}</strong> <span style={{color: STATUS_COLOR[r.status], fontWeight: 600}}>· {STATUS_LABEL[r.status]}</span>
                        <div>{r.relationship}{r.contact && ` · ${r.contact}`}</div>
                        <div style={{color: '#64748b'}}>{roleOf(r) ? `For: ${roleOf(r)}` : r.applicationRef ? 'For: an application you withdrew or removed' : 'For: any application'}</div>
                      </div>
                      <button type="button" aria-label={`Remove ${r.name}`} onClick={() => { commit(removeReferee(list, r.id)); if (drafting === r.id) setDrafting(null); }} style={{...linkBtn, color: '#b91c1c', alignSelf: 'flex-start'}}>Remove</button>
                    </div>
                    <div style={{display: 'flex', gap: '12px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap'}}>
                      <label style={{...labelStyle, display: 'flex', alignItems: 'center', gap: '6px'}}>Status
                        <select aria-label={`Status for ${r.name}`} value={r.status} onChange={e => commit(setRefereeStatus(list, r.id, e.target.value as RefereeStatus))} style={{...field, width: 'auto', marginTop: 0, padding: '4px 6px', fontSize: '13px'}}>
                          {REFEREE_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                        </select>
                      </label>
                      <button type="button" onClick={() => { setDrafting(drafting === r.id ? null : r.id); setText(requestDraft(r, yourName, roleOf(r))); setNote(''); }} style={linkBtn}>
                        {drafting === r.id ? 'Hide request' : 'Draft request'}
                      </button>
                    </div>
                    {drafting === r.id && (
                      <div style={{marginTop: '8px'}}>
                        <textarea aria-label={`Request to ${r.name}`} value={text} onChange={e => setText(e.target.value)} rows={10} style={{...field, fontFamily: 'inherit', lineHeight: 1.5, resize: 'vertical'}}/>
                        <button type="button" onClick={() => copy(text, 'Request copied.')} style={{...linkBtn, marginTop: '6px'}}>Copy request</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <button type="button" disabled={!agreed} onClick={() => copy(agreed, 'Referee details copied.')} style={{...linkBtn, marginTop: '12px', opacity: agreed ? 1 : 0.5, cursor: agreed ? 'pointer' : 'default'}}>Copy agreed referees</button>
              {!agreed && <span style={{marginLeft: '8px', fontSize: '12px', color: '#64748b'}}>Available once someone has agreed.</span>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
