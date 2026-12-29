import { useState } from 'react';
import { filterPins, loadPins, pinsToText, removePin, savePins } from '../utils/pins';
import type { Pin } from '../utils/pins';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
  /** Called after any change so the chat's Pin buttons stay in sync */
  onChange: (pins: Pin[]) => void;
  onAsk: (question: string) => void;
}

const smallBtn = {background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '12px', color: '#4f46e5', fontWeight: 600} as const;

export default function PinnedAnswersModal({ dark, onClose, onChange, onAsk }: Props) {
  const [list, setList] = useState<Pin[]>(loadPins);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null);
  const shown = filterPins(list, query);
  const commit = (next: Pin[]) => { setList(next); savePins(next); onChange(next); };
  const copy = async (p: Pin) => {
    let ok = true;
    try { await navigator.clipboard.writeText(p.answer); } catch { ok = false; }
    setCopied({ id: p.id, ok });
    setTimeout(() => setCopied(c => (c?.id === p.id ? null : c)), 1500);
  };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Pinned answers" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Pinned answers</h2>
          <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Answers you pinned with "Pin" in the chat. They stay on this device, even after New Chat.</p>

        {list.length === 0 ? (
          <p style={{fontSize: '13px', color: '#64748b', margin: 0}}>Nothing pinned yet. Tap "Pin" under a bot answer to keep it here.</p>
        ) : (
          <>
            <div style={{display: 'flex', gap: '8px', marginBottom: '12px'}}>
              <input type="search" aria-label="Search pinned answers" placeholder="Search pinned answers…" value={query} onChange={e => setQuery(e.target.value)}
                style={{flex: 1, minWidth: 0, padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box'}}/>
              <button type="button" onClick={() => downloadText(`pinned-answers-${new Date().toISOString().slice(0, 10)}.txt`, pinsToText(list), 'text/plain;charset=utf-8')}
                style={{background: 'none', border: '1px solid #d1d5db', borderRadius: '8px', padding: '0 10px', fontSize: '12px', cursor: 'pointer', color: '#334155'}}>Export .txt</button>
            </div>
            {shown.length === 0 && <p style={{fontSize: '13px', color: '#64748b', margin: 0}}>No pinned answer matches "{query.trim()}".</p>}
            <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
              {shown.map(p => (
                <li key={p.id} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
                  {p.question && <div style={{fontWeight: 600, marginBottom: '4px', overflowWrap: 'anywhere'}}>{p.question}</div>}
                  <div style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere'}}>{p.answer}</div>
                  <div style={{display: 'flex', gap: '14px', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap'}}>
                    <button type="button" onClick={() => copy(p)} style={{...smallBtn, color: copied?.id === p.id && !copied.ok ? '#dc2626' : '#4f46e5'}}>
                      {copied?.id === p.id ? (copied.ok ? 'Copied ✓' : 'Copy failed') : 'Copy'}
                    </button>
                    {p.question && <button type="button" onClick={() => onAsk(p.question)} style={smallBtn}>Ask again</button>}
                    <button type="button" onClick={() => commit(removePin(list, p.id))} aria-label={`Unpin answer: ${p.question || p.answer.slice(0, 40)}`} style={{...smallBtn, color: '#dc2626', marginLeft: 'auto'}}>Unpin</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
