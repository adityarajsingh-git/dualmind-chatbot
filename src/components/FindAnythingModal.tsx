import { useMemo, useRef, useState } from 'react';
import { FIND_GROUPS, MIN_QUERY, findAnything, type FindResult, type FindSources } from '../utils/findAnything';
import { splitByWords } from '../utils/helpTopics';

interface Props {
  dark: boolean;
  sources: FindSources;
  onClose: () => void;
  onPick: (r: FindResult) => void;
}

const CTA: Record<FindResult['kind'], string> = {
  help: 'Ask in chat', pin: 'Open Pinned answers', ticket: 'Open My tickets', application: 'Open My applications', chat: 'Open Chat history',
  claim: 'Open Expense claims', leave: 'Open Request leave', holiday: 'Open Holiday calendar',
  referee: 'Open Referees', win: 'Open Wins log', handover: 'Open Handover tracker', note: 'Open Interview practice',
};

function Marked({ text, query }: { text: string; query: string }) {
  return <>{splitByWords(text, query).map((p, i) => p.match ? <mark key={i} style={{background: '#fde68a', padding: 0}}>{p.text}</mark> : <span key={i}>{p.text}</span>)}</>;
}

export default function FindAnythingModal({ dark, sources, onClose, onPick }: Props) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => findAnything(sources, query), [sources, query]);
  const searching = query.trim().length >= MIN_QUERY;

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Find anything" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Find anything</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 10px', fontSize: '13px', color: '#64748b'}}>Search help topics, pinned answers, tickets, applications, saved chats, expense claims, leave requests, holidays, referees, wins, handover tasks and interview notes at once. Everything stays on this device.</p>
        <input ref={inputRef} autoFocus type="search" aria-label="Search everything" placeholder="Try: laptop, notice period, analyst" value={query} maxLength={100}
          onChange={(e) => setQuery(e.target.value)}
          style={{width: '100%', boxSizing: 'border-box', padding: '9px 12px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', marginBottom: '12px'}} />
        <div role="status" style={{fontSize: '12px', color: '#64748b', marginBottom: '8px'}}>
          {!searching ? `Type at least ${MIN_QUERY} letters.` : results.length === 0 ? '' : `${results.length} ${results.length === 1 ? 'result' : 'results'}`}
        </div>
        {searching && results.length === 0 && (
          <p style={{fontSize: '13px', color: '#334155', margin: 0, padding: '10px', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            Nothing found for “{query.trim()}”. Try fewer or different words, or ask the question in chat.
          </p>
        )}
        {FIND_GROUPS.map(g => {
          const rows = results.filter(r => r.kind === g.kind);
          if (!rows.length) return null;
          return (
            <section key={g.kind} aria-label={g.label} style={{marginBottom: '12px'}}>
              <h3 style={{margin: '0 0 6px', fontSize: '14px', color: '#1f2937'}}>{g.label} <span style={{color: '#64748b', fontWeight: 400}}>({rows.length})</span></h3>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px'}}>
                {rows.map(r => (
                  <li key={`${r.kind}:${r.id}`} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px'}}>
                    <div style={{fontWeight: 600, fontSize: '13px', color: '#1f2937', overflowWrap: 'anywhere'}}><Marked text={r.title} query={query} /></div>
                    <div style={{fontSize: '12px', color: '#64748b', overflowWrap: 'anywhere'}}><Marked text={r.detail} query={query} /></div>
                    <button type="button" aria-label={`${CTA[r.kind]}: ${r.title}`} onClick={() => onPick(r)} style={{background: 'none', border: 'none', padding: '4px 0 0', cursor: 'pointer', fontSize: '12px', color: '#4f46e5', fontWeight: 600}}>{CTA[r.kind]}</button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
