import { useState } from 'react';
import { claimsToCsv, CLAIM_CATEGORIES, CLAIM_STATUSES, MAX_NOTE, addClaim, formatRupees, loadClaims, monthLabel, monthlyTotals, removeClaim, saveClaims, setClaimStatus, validateClaim } from '../utils/claims';
import type { Claim, ClaimDraft, ClaimStatus } from '../utils/claims';
import { toIso } from '../utils/leaveRequests';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const statusColor: Record<ClaimStatus, string> = { submitted: '#4f46e5', approved: '#b45309', paid: '#047857', rejected: '#b91c1c' };
const empty: ClaimDraft = { category: 'Travel', amount: '', date: '', note: '' };

export default function ClaimsModal({ dark, onClose, onAsk }: Props) {
  const [list, setList] = useState<Claim[]>(loadClaims);
  const [draft, setDraft] = useState<ClaimDraft>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const update = (patch: Partial<ClaimDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setDone(''); };
  const commit = (next: Claim[]) => { setList(next); saveClaims(next); };
  const totals = monthlyTotals(list);
  const today = toIso(new Date());

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Expense claims" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Expense claims</h2>
          <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Keep a private log of the expenses you claim. Claims are saved on this device only and are not sent to finance, so still submit them in the reimbursement portal. Update the status yourself as it moves along.</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          const errs = validateClaim(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addClaim(list, draft));
          setDone('Claim added. Remember to submit it in the reimbursement portal.');
          setDraft({ ...empty, category: draft.category });
        }}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '10px'}}>
            <label style={labelStyle}>Category
              <select value={draft.category} onChange={e => update({ category: e.target.value })} style={field}>
                {CLAIM_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label style={labelStyle}>Amount (₹)
              <input type="text" inputMode="decimal" value={draft.amount} aria-invalid={!!errors.amount} onChange={e => update({ amount: e.target.value })} style={{...field, borderColor: errors.amount ? '#dc2626' : '#d1d5db'}}/>
              {errors.amount && <span role="alert" style={errStyle}>{errors.amount}</span>}
            </label>
            <label style={labelStyle}>Expense date
              <input type="date" value={draft.date} max={today} aria-invalid={!!errors.date} onChange={e => update({ date: e.target.value })} style={{...field, borderColor: errors.date ? '#dc2626' : '#d1d5db'}}/>
              {errors.date && <span role="alert" style={errStyle}>{errors.date}</span>}
            </label>
          </div>
          <label style={labelStyle}>Note (optional)
            <textarea value={draft.note} maxLength={MAX_NOTE} rows={2} onChange={e => update({ note: e.target.value })} style={{...field, resize: 'vertical', fontFamily: 'inherit'}}/>
          </label>
          <div role="status" style={{fontSize: '13px', color: '#047857', fontWeight: 600, margin: '10px 0', minHeight: '18px'}}>{done && `✓ ${done}`}</div>
          <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Add claim</button>
        </form>

        {totals.length > 0 && (
          <>
            <h3 style={{fontSize: '14px', margin: '18px 0 8px'}}>Totals by month</h3>
            <ul style={{listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', color: '#334155'}}>
              {totals.map(t => (
                <li key={t.month} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '4px 0', borderTop: '1px solid #f1f5f9'}}>
                  <span>{monthLabel(t.month)} · {t.count} {t.count === 1 ? 'claim' : 'claims'}</span>
                  <span><strong>{formatRupees(t.total)}</strong>{t.pending > 0 && <span style={{color: '#b45309'}}> ({formatRupees(t.pending)} pending)</span>}</span>
                </li>
              ))}
            </ul>
            <div style={{fontSize: '11px', color: '#64748b', marginTop: '4px'}}>Rejected claims are not counted.</div>
          </>
        )}

        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 0 8px'}}>
          <h3 style={{fontSize: '14px', margin: 0}}>Your claims</h3>
          {list.length > 0 && <button type="button" onClick={() => downloadText(`expense-claims-${today}.csv`, claimsToCsv(list))} style={{background: 'none', border: '1px solid #d1d5db', borderRadius: '999px', color: '#475569', cursor: 'pointer', padding: '3px 10px', fontSize: '12px'}}>⬇ Export CSV</button>}
        </div>
        {list.length === 0 && <p style={{fontSize: '13px', color: '#64748b', margin: 0}}>No claims yet. Add an expense above to start the log.</p>}
        <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {list.map(c => (
            <li key={c.id} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px'}}>
                <strong>{c.category} · {formatRupees(c.amount)}</strong>
                <span style={{color: statusColor[c.status], fontWeight: 600}}>{CLAIM_STATUSES.find(s => s.key === c.status)?.label}</span>
              </div>
              <div>{c.date}</div>
              {c.note && <div style={{color: '#64748b'}}>{c.note}</div>}
              <div style={{display: 'flex', gap: '12px', alignItems: 'center', marginTop: '6px'}}>
                <label style={{fontSize: '12px', color: '#64748b'}}>Status{' '}
                  <select aria-label={`Status of ${c.category} claim on ${c.date}`} value={c.status} onChange={e => commit(setClaimStatus(list, c.id, e.target.value as ClaimStatus))} style={{padding: '3px 6px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '12px'}}>
                    {CLAIM_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => commit(removeClaim(list, c.id))} aria-label={`Delete ${c.category} claim on ${c.date}`} style={{background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'}}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onAsk('How do I claim a reimbursement?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '12px', fontSize: '13px'}}>Ask in chat how reimbursement works</button>
      </div>
    </div>
  );
}
