import { jobRoles } from '../data/mockData';
import type { Application } from '../utils/applications';
import { buildChecklist, checklistProgress, type ChecklistAction } from '../utils/checklist';
import { loadPrepProgress } from '../utils/interviewPrep';
import { loadShortlist } from '../utils/shortlist';

interface Props {
  dark: boolean;
  hasResume: boolean;
  applications: Application[];
  onClose: () => void;
  /** Close this modal and open the place where the step can be finished */
  onGo: (action: ChecklistAction) => void;
}

export default function ChecklistModal({ dark, hasResume, applications, onClose, onGo }: Props) {
  // Shortlist and prep ticks live in storage (their modals own them), so read them fresh each time this opens.
  const items = buildChecklist({ hasResume, applications, shortlist: loadShortlist(jobRoles), prep: loadPrepProgress(), jobs: jobRoles });
  const { done, total } = checklistProgress(items);
  const complete = done === total;

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Application checklist" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Application checklist</h2>
          <button aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>
          Ticks appear on their own as you use DualMind; nothing to maintain by hand.
        </p>
        <div role="status" style={{fontSize: '13px', fontWeight: 600, color: complete ? '#047857' : '#4338ca', marginBottom: '8px'}}>
          {complete ? `All ${total} steps done ✓` : `${done} of ${total} steps done`}
        </div>
        <div role="progressbar" aria-label="Checklist progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
          style={{height: '6px', borderRadius: '3px', backgroundColor: '#e5e7eb', marginBottom: '14px', overflow: 'hidden'}}>
          <div style={{width: `${(done / total) * 100}%`, height: '100%', backgroundColor: complete ? '#10b981' : '#6366f1'}} />
        </div>
        <ul style={{listStyle: 'none', margin: 0, padding: 0}}>
          {items.map((i) => (
            <li key={i.id} style={{display: 'flex', gap: '10px', alignItems: 'center', padding: '10px 0', borderTop: '1px solid #f1f5f9'}}>
              <span aria-hidden="true" style={{fontSize: '18px', color: i.done ? '#10b981' : '#9ca3af'}}>{i.done ? '✓' : '○'}</span>
              <div style={{flex: 1, minWidth: 0}}>
                <div style={{fontSize: '14px', fontWeight: 600, color: '#1f2937'}}>
                  {i.label}<span className="dm-sr-only">{i.done ? ' (done)' : ' (to do)'}</span>
                </div>
                <div style={{fontSize: '12px', color: '#64748b'}}>{i.hint}</div>
              </div>
              {!i.done && (
                <button onClick={() => onGo(i.id)} style={{padding: '6px 10px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap'}}>
                  {i.cta}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
