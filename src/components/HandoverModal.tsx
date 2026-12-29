import { useState } from 'react';
import { MAX_TEXT, addTask, buildHandoverText, loadHandover, removeTask, saveHandover, sortTasks, summarize, taskState, toggleTask, validateTask } from '../utils/handover';
import type { HandoverDraft, HandoverTask, TaskState } from '../utils/handover';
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
const BADGE: Record<TaskState, { text: string; color: string } | null> = {
  overdue: { text: 'Overdue', color: '#b91c1c' }, soon: { text: 'Due soon', color: '#b45309' }, later: null, undated: null, done: { text: 'Done', color: '#047857' },
};

export default function HandoverModal({ dark, onClose }: Props) {
  const today = toIso(new Date());
  const [list, setList] = useState<HandoverTask[]>(loadHandover);
  const [draft, setDraft] = useState<HandoverDraft>({ title: '', owner: '', due: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const update = (patch: Partial<HandoverDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setNote(''); };
  const commit = (next: HandoverTask[]) => { setList(next); saveHandover(next); };
  const sum = summarize(list);
  const text = buildHandoverText(list);

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Handover tracker" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Handover tracker</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>List what you are handing over, who takes it and by when, so nothing slips in your notice period. Saved on this device only (up to 60 tasks).</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateTask(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addTask(list, draft));
          setNote('Task added.');
          setDraft({ title: '', owner: draft.owner, due: '' });
        }}>
          <div style={{display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '10px'}}>
            <label style={labelStyle}>Task
              <input type="text" maxLength={MAX_TEXT + 30} value={draft.title} aria-invalid={!!errors.title} onChange={e => update({ title: e.target.value })} placeholder="e.g. Document the release process" style={{...field, borderColor: errors.title ? '#dc2626' : '#d1d5db'}}/>
              {errors.title && <span role="alert" style={errStyle}>{errors.title}</span>}
            </label>
            <label style={labelStyle}>Handing over to
              <input type="text" maxLength={80} value={draft.owner} aria-invalid={!!errors.owner} onChange={e => update({ owner: e.target.value })} placeholder="e.g. Asha" style={{...field, borderColor: errors.owner ? '#dc2626' : '#d1d5db'}}/>
              {errors.owner && <span role="alert" style={errStyle}>{errors.owner}</span>}
            </label>
            <label style={labelStyle}>Due date (optional)
              <input type="date" value={draft.due} min={today} aria-invalid={!!errors.due} onChange={e => update({ due: e.target.value })} style={{...field, borderColor: errors.due ? '#dc2626' : '#d1d5db'}}/>
              {errors.due && <span role="alert" style={errStyle}>{errors.due}</span>}
            </label>
          </div>
          <button type="submit" style={{padding: '8px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '14px'}}>Add task</button>
          {note && <span role="status" style={{marginLeft: '10px', fontSize: '13px', color: '#047857'}}>{note}</span>}
        </form>

        <div style={{borderTop: '1px solid #e2e8f0', marginTop: '16px', paddingTop: '14px'}}>
          {list.length === 0 ? (
            <p role="status" style={{fontSize: '13px', color: '#64748b', margin: 0}}>No handover tasks yet. Start with the work only you know how to do.</p>
          ) : (
            <>
              <div style={{fontSize: '13px', color: '#334155', marginBottom: '6px'}} role="status">
                {sum.done} of {sum.total} done{sum.overdue > 0 && <strong style={{color: '#b91c1c'}}> · {sum.overdue} overdue</strong>}{sum.soon > 0 && <strong style={{color: '#b45309'}}> · {sum.soon} due soon</strong>}
              </div>
              <div role="progressbar" aria-label="Handover progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={sum.percent} style={{height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '12px'}}>
                <div style={{width: `${sum.percent}%`, height: '100%', background: '#4f46e5'}} />
              </div>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
                {sortTasks(list).map(t => {
                  const badge = BADGE[taskState(t)];
                  return (
                    <li key={t.id} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
                      <label style={{display: 'flex', gap: '8px', alignItems: 'flex-start', cursor: 'pointer', minWidth: 0}}>
                        <input type="checkbox" checked={t.done} onChange={() => commit(toggleTask(list, t.id))} aria-label={`Mark done: ${t.title}`} style={{marginTop: '3px'}} />
                        <span style={{overflowWrap: 'anywhere'}}>
                          <strong style={{textDecoration: t.done ? 'line-through' : 'none'}}>{t.title}</strong>
                          <span style={{display: 'block', color: '#64748b'}}>{t.owner}{t.due ? ` · due ${t.due}` : ''}{badge && <span style={{color: badge.color, fontWeight: 600}}> · {badge.text}</span>}</span>
                        </span>
                      </label>
                      <button type="button" aria-label={`Delete task: ${t.title}`} onClick={() => commit(removeTask(list, t.id))} style={{...linkBtn, color: '#b91c1c', alignSelf: 'flex-start'}}>Delete</button>
                    </li>
                  );
                })}
              </ul>
              <div style={{display: 'flex', gap: '14px', marginTop: '12px'}}>
                <button type="button" onClick={async () => {
                  try { await navigator.clipboard.writeText(text); setNote('Plan copied.'); } catch { setNote('Could not copy. Use Download instead.'); }
                }} style={linkBtn}>Copy handover plan</button>
                <button type="button" onClick={() => downloadText('handover-plan.txt', text, 'text/plain;charset=utf-8')} style={linkBtn}>Download .txt</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
