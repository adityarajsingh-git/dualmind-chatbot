import { useState } from 'react';
import { ONBOARDING_GROUPS, loadOnboarding, onboardingProgress, saveOnboarding, toggleStep } from '../utils/onboarding';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

export default function OnboardingModal({ dark, onClose, onAsk }: Props) {
  const [done, setDone] = useState<string[]>(loadOnboarding);
  const { done: count, total } = onboardingProgress(done);
  const update = (next: string[]) => { setDone(next); saveOnboarding(next); };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="New joiner checklist" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>New joiner checklist</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>A general starter list. Ticks stay on this device only; your HR team may have extra steps.</p>
        <div role="status" style={{fontSize: '13px', fontWeight: 600, color: count === total ? '#047857' : '#4338ca', marginBottom: '10px'}}>
          {count === total ? `All ${total} steps done ✓` : `${count} of ${total} done`}
        </div>
        {ONBOARDING_GROUPS.map((g) => (
          <fieldset key={g.title} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '8px 12px', margin: '0 0 10px'}}>
            <legend style={{fontSize: '13px', fontWeight: 700, padding: '0 6px', color: '#334155'}}>{g.title}</legend>
            {g.steps.map((s) => (
              <div key={s.id} style={{display: 'flex', gap: '8px', alignItems: 'flex-start', justifyContent: 'space-between', padding: '6px 0', fontSize: '14px', color: '#1f2937'}}>
                <label style={{display: 'flex', gap: '8px', alignItems: 'flex-start', cursor: 'pointer'}}>
                  <input type="checkbox" checked={done.includes(s.id)} onChange={() => update(toggleStep(done, s.id))} style={{marginTop: '3px'}} />
                  <span>{s.text}</span>
                </label>
                <button type="button" aria-label={`Ask in chat: ${s.text}`} onClick={() => onAsk(s.ask)} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '12px', whiteSpace: 'nowrap'}}>Ask</button>
              </div>
            ))}
          </fieldset>
        ))}
        <button type="button" onClick={() => update([])} disabled={done.length === 0}
          style={{padding: '8px 14px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: done.length === 0 ? 'default' : 'pointer', fontSize: '13px', fontWeight: 600, opacity: done.length === 0 ? 0.5 : 1}}>
          Reset checklist
        </button>
      </div>
    </div>
  );
}
