import { useMemo, useState } from 'react';
import { buildPipeline, draftToText, followUpDraft, FOLLOW_UP_KINDS, STALE_DAYS, type FollowUpKind } from '../utils/pipeline';
import type { Application } from '../utils/applications';

interface Props {
  dark: boolean;
  applications: Application[];
  onClose: () => void;
  onOpenApplications: () => void;
}

const pill = {padding: '3px 8px', backgroundColor: 'white', color: '#3730a3', border: '1px solid #c7d2fe', borderRadius: '6px', cursor: 'pointer', fontSize: '11px'} as const;

export default function PipelineModal({ dark, applications, onClose, onOpenApplications }: Props) {
  const columns = useMemo(() => buildPipeline(applications), [applications]);
  const staleCount = columns.reduce((n, c) => n + c.items.filter(i => i.stale).length, 0);
  const [draft, setDraft] = useState<{ ref: string; kind: FollowUpKind } | null>(null);
  const [copied, setCopied] = useState('');
  const open = applications.find(a => a.ref === draft?.ref);
  const text = open && draft ? draftToText(followUpDraft(draft.kind, open)) : '';

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Application pipeline" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Application pipeline</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Your applications by stage. Stages are a labelled demo, not a real review. Drafts are plain text you copy into your own email.</p>

        {applications.length === 0 ? (
          <p style={{fontSize: '13px', color: '#334155', margin: 0, padding: '10px', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            No applications yet. Apply to a role from Open roles and it appears here.
          </p>
        ) : (
          <>
            <div role="status" style={{fontSize: '13px', marginBottom: '10px', color: staleCount ? '#b45309' : '#166534'}}>
              {staleCount ? `⏰ ${staleCount} ${staleCount === 1 ? 'application has' : 'applications have'} had no movement for ${STALE_DAYS}+ days. Consider a nudge.` : '✅ Nothing is stale.'}
            </div>
            {columns.map(c => (
              <section key={c.stage} aria-label={`${c.label} (${c.items.length})`} style={{marginBottom: '12px'}}>
                <h3 style={{margin: '0 0 6px', fontSize: '14px', color: '#1f2937'}}>{c.label} <span style={{color: '#64748b', fontWeight: 400}}>({c.items.length})</span></h3>
                {c.items.length === 0 && <div style={{fontSize: '12px', color: '#94a3b8'}}>None</div>}
                <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px'}}>
                  {c.items.map(({ app, idleDays, stale }) => (
                    <li key={app.ref} style={{border: `1px solid ${stale ? '#fcd34d' : '#e2e8f0'}`, background: stale ? '#fffbeb' : 'white', borderRadius: '10px', padding: '8px 10px'}}>
                      <div style={{fontWeight: 600, fontSize: '13px', color: '#1f2937', overflowWrap: 'anywhere'}}>{app.jobTitle}</div>
                      <div style={{fontSize: '12px', color: '#64748b'}}>{app.ref} · {idleDays === 0 ? 'active today' : `${idleDays}d without movement`}{stale ? ' · stale' : ''}</div>
                      <div style={{display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px'}}>
                        {FOLLOW_UP_KINDS.map(k => (
                          <button key={k.id} type="button" aria-label={`${k.label} for ${app.jobTitle} ${app.ref}`} onClick={() => { setCopied(''); setDraft({ ref: app.ref, kind: k.id }); }} style={pill}>{k.label}</button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}

        {open && draft && (
          <div style={{marginTop: '8px', paddingTop: '12px', borderTop: '1px solid #e2e8f0'}}>
            <div style={{fontWeight: 600, fontSize: '14px', color: '#1f2937', marginBottom: '4px'}}>Draft: {FOLLOW_UP_KINDS.find(k => k.id === draft.kind)?.label}</div>
            <textarea aria-label="Email draft" readOnly value={text} rows={10} style={{width: '100%', boxSizing: 'border-box', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '12px', fontFamily: 'inherit', resize: 'vertical'}} />
            <div style={{display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap'}}>
              <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied('Copied to clipboard.'), () => setCopied('Could not copy. Select the text and copy it by hand.'))} style={{...pill, padding: '6px 12px', fontSize: '12px'}}>Copy draft</button>
              <button type="button" onClick={() => setDraft(null)} style={{...pill, padding: '6px 12px', fontSize: '12px'}}>Close draft</button>
              <span role="status" style={{fontSize: '12px', color: '#64748b'}}>{copied}</span>
            </div>
          </div>
        )}

        <button type="button" onClick={onOpenApplications} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '12px', fontSize: '13px'}}>Open My applications</button>
      </div>
    </div>
  );
}
