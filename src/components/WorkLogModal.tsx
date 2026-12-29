import { useState } from 'react';
import { MAX_HOURS, PLACES, loadWorkLog, logDay, monthLabel, monthOf, monthsIn, removeDay, saveWorkLog, setLimit, summarizeMonth, validateDay, workLogCsv } from '../utils/workLog';
import type { WorkDraft, WorkLog, WorkPlace } from '../utils/workLog';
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
const placeLabel = (p: WorkPlace) => PLACES.find(x => x.key === p)!.label;

export default function WorkLogModal({ dark, onClose }: Props) {
  const today = toIso(new Date());
  const [log, setLog] = useState<WorkLog>(loadWorkLog);
  const [draft, setDraft] = useState<WorkDraft>({ date: today, place: 'office', hours: '8' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [month, setMonth] = useState('');
  const [note, setNote] = useState('');
  const update = (patch: Partial<WorkDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setNote(''); };
  const commit = (next: WorkLog) => { setLog(next); saveWorkLog(next); };
  const months = monthsIn(log);
  const shownMonth = months.includes(month) ? month : (months[0] ?? '');
  const sum = summarizeMonth(log, shownMonth);
  const rows = log.days.filter(d => monthOf(d.date) === shownMonth);

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Work-from-home log" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Work-from-home log</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Log where you worked and for how long, and see a monthly summary against your WFH allowance. Saved on this device only; it is not shared with HR.</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateDay(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          const replaced = log.days.some(d => d.date === draft.date);
          commit(logDay(log, draft));
          setMonth(monthOf(draft.date));
          setNote(replaced ? 'Day updated.' : 'Day logged.');
        }}>
          <div style={{display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '10px'}}>
            <label style={labelStyle}>Date
              <input type="date" value={draft.date} max={today} aria-invalid={!!errors.date} onChange={e => update({ date: e.target.value })} style={{...field, borderColor: errors.date ? '#dc2626' : '#d1d5db'}}/>
              {errors.date && <span role="alert" style={errStyle}>{errors.date}</span>}
            </label>
            <label style={labelStyle}>Where did you work?
              <select value={draft.place} onChange={e => update({ place: e.target.value as WorkPlace })} style={field}>
                {PLACES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
            <label style={labelStyle}>Hours worked
              <input type="text" inputMode="decimal" value={draft.hours} aria-invalid={!!errors.hours} onChange={e => update({ hours: e.target.value })} placeholder={`0.5 to ${MAX_HOURS}`} style={{...field, borderColor: errors.hours ? '#dc2626' : '#d1d5db'}}/>
              {errors.hours && <span role="alert" style={errStyle}>{errors.hours}</span>}
            </label>
          </div>
          <button type="submit" style={{padding: '8px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '14px'}}>Log day</button>
          {note && <span role="status" style={{marginLeft: '10px', fontSize: '13px', color: '#047857'}}>{note}</span>}
        </form>

        <div style={{borderTop: '1px solid #e2e8f0', marginTop: '16px', paddingTop: '14px'}}>
          <label style={labelStyle}>WFH allowance per month (days, optional)
            <input type="number" min={0} max={31} value={log.wfhLimit || ''} onChange={e => commit(setLimit(log, e.target.value))} placeholder="No limit" style={{...field, marginBottom: '12px'}}/>
          </label>
          {rows.length === 0 ? (
            <p role="status" style={{fontSize: '13px', color: '#64748b', margin: 0}}>No days logged yet. Add today above to start your monthly summary.</p>
          ) : (
            <>
              <label style={labelStyle}>Month
                <select value={shownMonth} onChange={e => setMonth(e.target.value)} style={{...field, marginBottom: '10px'}}>
                  {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
                </select>
              </label>
              <div role="status" style={{fontSize: '13px', color: '#334155', marginBottom: '10px', padding: '8px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px'}}>
                {sum.days} {sum.days === 1 ? 'day' : 'days'} · {sum.hours} h (avg {sum.avgHours} h)<br/>
                Office {sum.byPlace.office} · WFH {sum.byPlace.wfh}{log.wfhLimit > 0 ? ` of ${log.wfhLimit}` : ''} · Field {sum.byPlace.field}
                {sum.wfhOver > 0 && <strong style={{display: 'block', color: '#b91c1c'}}>{sum.wfhOver} WFH {sum.wfhOver === 1 ? 'day' : 'days'} over your allowance</strong>}
              </div>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px'}}>
                {rows.map(d => (
                  <li key={d.date} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '6px 10px', fontSize: '13px', color: '#334155'}}>
                    <span>{d.date} · {placeLabel(d.place)} · {d.hours} h</span>
                    <button type="button" aria-label={`Delete ${d.date}`} onClick={() => commit(removeDay(log, d.date))} style={{...linkBtn, color: '#b91c1c'}}>Delete</button>
                  </li>
                ))}
              </ul>
              <div style={{marginTop: '12px'}}>
                <button type="button" onClick={() => downloadText(`work-log-${shownMonth}.csv`, workLogCsv(log, shownMonth))} style={linkBtn}>Export {monthLabel(shownMonth)} as CSV</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
