import { useState } from 'react';
import { MAX_REASON, counterEmail, emptyNegotiation, loadNegotiations, saveNegotiations, scenarios, talkingPoints, validateNegotiation } from '../utils/negotiation';
import type { NegotiationDraft } from '../utils/negotiation';
import { loadOffers } from '../utils/offers';
import { formatInr, loadPayrollForm } from '../utils/payroll';
import { downloadText } from '../utils/exportFile';

interface Props {
  dark: boolean;
  onClose: () => void;
  /** Empty state: jump to Compare offers to add an offer first */
  onAddOffer: () => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const cell = {padding: '6px 8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', fontSize: '13px'} as const;
const linkBtn = {background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, fontSize: '13px'} as const;

export default function NegotiationModal({ dark, onClose, onAddOffer }: Props) {
  const [offers] = useState(loadOffers);
  const [form] = useState(loadPayrollForm);
  const [saved, setSaved] = useState(loadNegotiations);
  const [offerId, setOfferId] = useState(offers[0]?.id ?? '');
  const [edited, setEdited] = useState<string | null>(null); // hand-edited email text; reset when a figure changes
  const [note, setNote] = useState('');
  const offer = offers.find(o => o.id === offerId);
  const draft: NegotiationDraft | null = offer ? (saved[offer.id] ?? emptyNegotiation(offer)) : null;
  const errors = offer && draft ? validateNegotiation(offer, draft) : {};
  const valid = !!offer && Object.keys(errors).length === 0;

  const update = (patch: Partial<NegotiationDraft>) => {
    if (!offer || !draft) return;
    const next = { ...saved, [offer.id]: { ...draft, ...patch } };
    setSaved(next); saveNegotiations(next); setEdited(null); setNote('');
  };
  const input = (key: keyof NegotiationDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={labelStyle}>{label}
      <input value={draft![key]} aria-invalid={!!errors[key]} onChange={e => update({ [key]: e.target.value })} style={{...field, borderColor: errors[key] ? '#dc2626' : '#d1d5db'}} {...props}/>
      {errors[key] && <span role="alert" style={errStyle}>{errors[key]}</span>}
    </label>
  );
  const email = offer && draft && valid ? (edited ?? counterEmail(offer, draft)) : '';

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Negotiation helper" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '620px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Negotiation helper</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Pick a saved offer, set what you want to ask for and the lowest you would accept, and get a counter-offer email. Figures are saved on this device only; nothing is sent to the employer.</p>

        {!offer || !draft ? (
          <div role="status" style={{fontSize: '13px', color: '#64748b'}}>
            <p style={{margin: '0 0 8px'}}>No saved offers yet. Add the offer you received in Compare offers first.</p>
            <button type="button" onClick={onAddOffer} style={linkBtn}>Add an offer</button>
          </div>
        ) : (
          <>
            <label style={labelStyle}>Offer
              <select value={offer.id} onChange={e => { setOfferId(e.target.value); setEdited(null); setNote(''); }} style={field}>
                {offers.map(o => <option key={o.id} value={o.id}>{o.name} ({formatInr(o.ctc)})</option>)}
              </select>
            </label>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', margin: '10px 0'}}>
              {input('target', 'My target CTC (₹ / year)', { inputMode: 'decimal' })}
              {input('floor', 'Lowest I would accept (₹ / year)', { inputMode: 'decimal' })}
              {input('current', 'Current CTC (optional)', { inputMode: 'decimal' })}
            </div>

            {valid && (
              <>
                <div style={{overflowX: 'auto'}}>
                  <table style={{borderCollapse: 'collapse', width: '100%', minWidth: '420px'}}>
                    <caption style={{textAlign: 'left', fontSize: '13px', fontWeight: 700, color: '#1e293b', paddingBottom: '6px'}}>What each figure means</caption>
                    <thead><tr>{['', 'Yearly CTC', 'Take-home / month', 'More than offer', 'Hike on current'].map(h => <th key={h} scope="col" style={cell}>{h}</th>)}</tr></thead>
                    <tbody>
                      {scenarios(offer, draft, form).map(s => (
                        <tr key={s.label}>
                          <th scope="row" style={cell}>{s.label}</th>
                          <td style={cell}>{formatInr(s.ctc)}</td>
                          <td style={{...cell, fontWeight: 700}}>{formatInr(s.netMonthly)}</td>
                          <td style={cell}>{s.upliftPct ? `+${s.upliftPct}%` : '—'}</td>
                          <td style={cell}>{s.hikePct === null ? '—' : `${s.hikePct > 0 ? '+' : ''}${s.hikePct}%`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p style={{fontSize: '12px', color: '#64748b', margin: '6px 0 12px'}}>Estimates: take-home uses the fixed part of the CTC and the percentages saved in the Salary estimator.</p>

                <h3 style={{fontSize: '14px', margin: '0 0 6px'}}>Talking points</h3>
                <ul style={{margin: '0 0 14px', paddingLeft: '18px', fontSize: '13px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '4px'}}>
                  {talkingPoints(offer, draft).map(p => <li key={p}>{p}</li>)}
                </ul>

                <h3 style={{fontSize: '14px', margin: '0 0 6px'}}>Counter-offer email</h3>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '8px'}}>
                  {input('name', 'Your name (for the sign-off)', { maxLength: 60 })}
                  {input('reason', 'Why you are asking (optional)', { maxLength: MAX_REASON + 40, placeholder: 'e.g. Market rate for this role is higher.' })}
                </div>
                <textarea aria-label="Counter-offer email" value={email} onChange={e => { setEdited(e.target.value); setNote(''); }} rows={12} style={{...field, fontFamily: 'inherit', lineHeight: 1.5, resize: 'vertical'}}/>
                <div style={{display: 'flex', gap: '14px', marginTop: '8px', alignItems: 'center'}}>
                  <button type="button" onClick={async () => {
                    try { await navigator.clipboard.writeText(email); setNote('Email copied.'); } catch { setNote('Could not copy. Use Download instead.'); }
                  }} style={linkBtn}>Copy email</button>
                  <button type="button" onClick={() => downloadText(`counter-offer-${offer.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.txt`, email, 'text/plain;charset=utf-8')} style={linkBtn}>Download .txt</button>
                  <span role="status" style={{fontSize: '13px', color: '#047857'}}>{note}</span>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
