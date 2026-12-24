import { useState } from 'react';
import { employeeHelpFAQs } from '../data/mockData';
import { helpCategories, filterHelpTopics, splitByWords } from '../utils/helpTopics';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

export default function HelpTopicsModal({ dark, onClose, onAsk }: Props) {
  const [topicCat, setTopicCat] = useState('All');
  const [topicQuery, setTopicQuery] = useState('');
  const [topicOpen, setTopicOpen] = useState<string | null>(null);
  const hl = (t: string) => splitByWords(t, topicQuery).map((p, i) => p.match ? <mark key={i}>{p.text}</mark> : p.text);
  const topics = filterHelpTopics(employeeHelpFAQs, topicCat, topicQuery);
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Help topics" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Help topics</h2>
          <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <input
          type="search"
          aria-label="Search help topics"
          placeholder="Search topics…"
          value={topicQuery}
          onChange={e => setTopicQuery(e.target.value)}
          style={{width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginBottom: '10px'}}
        />
        <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
          {['All', ...helpCategories(employeeHelpFAQs)].map((c) => (
            <button
              key={c}
              aria-pressed={topicCat === c}
              onClick={() => setTopicCat(c)}
              style={{padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', border: '1px solid #c7d2fe', backgroundColor: topicCat === c ? '#4f46e5' : 'white', color: topicCat === c ? 'white' : '#4f46e5'}}
            >
              {c}
            </button>
          ))}
        </div>
        <div role="status" style={{fontSize: '12px', color: '#64748b', marginBottom: '8px'}}>{topics.length} {topics.length === 1 ? 'topic' : 'topics'}</div>
        {topics.length === 0 ? (
          <p style={{color: '#64748b', fontSize: '14px'}}>
            No topics match “{topicQuery.trim()}”.{' '}
            <button onClick={() => { setTopicQuery(''); setTopicCat('All'); }} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '14px'}}>Clear filters</button>
          </p>
        ) : topics.map((f) => {
          const open = topicOpen === f.question;
          return (
            <div key={f.question} style={{border: '1px solid #e5e7eb', borderRadius: '10px', marginBottom: '8px'}}>
              <button
                aria-expanded={open}
                onClick={() => setTopicOpen(open ? null : f.question)}
                style={{width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', cursor: 'pointer', fontSize: '14px', fontWeight: 600, color: '#1e293b', display: 'flex', justifyContent: 'space-between', gap: '8px'}}
              >
                <span>{hl(f.question)} <span style={{fontWeight: 500, fontSize: '11px', color: '#64748b'}}>· {f.source || 'General'}</span></span>
                <span aria-hidden="true">{open ? '−' : '+'}</span>
              </button>
              {open && (
                <div style={{padding: '0 14px 12px'}}>
                  <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}>{hl(f.answer)}</div>
                  <button
                    onClick={() => { onAsk(f.question); }}
                    style={{padding: '6px 14px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600}}
                  >
                    Ask in chat
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
