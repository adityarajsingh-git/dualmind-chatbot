import { useState } from 'react';
import { MAX_OFFERS, offersToCsv, offersToText, addOffer, compareOffers, daysUntilJoining, emptyOfferDraft, loadOffers, removeOffer, saveOffers, validateOffer } from '../utils/offers';
import type { Offer, OfferDraft } from '../utils/offers';
import { formatInr, loadPayrollForm } from '../utils/payroll';
import { downloadText } from '../utils/exportFile';
import OfferDecisionSheet from './OfferDecisionSheet';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const field = {width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'} as const;
const labelStyle = {fontSize: '12px', fontWeight: 600, color: '#374151'} as const;
const errStyle = {display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'} as const;
const cell = {padding: '6px 8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', fontSize: '13px', verticalAlign: 'top'} as const;

const pill = {background: 'none', border: '1px solid #d1d5db', borderRadius: '999px', color: '#475569', cursor: 'pointer', padding: '3px 10px', fontSize: '12px'} as const;

function joiningText(o: Offer): string {
  const d = daysUntilJoining(o);
  if (d === null) return 'Not set';
  const when = new Date(o.joiningDate + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  return d === 0 ? `${when} (today)` : d > 0 ? `${when} (in ${d} days)` : `${when} (passed)`;
}

export default function OffersModal({ dark, onClose, onAsk }: Props) {
  const [list, setList] = useState<Offer[]>(loadOffers);
  const [draft, setDraft] = useState<OfferDraft>(emptyOfferDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const [form] = useState(loadPayrollForm);
  const [copied, setCopied] = useState('');
  const update = (patch: Partial<OfferDraft>) => { setDraft(p => ({ ...p, ...patch })); setErrors({}); setDone(''); setCopied(''); };
  const commit = (next: Offer[]) => { setList(next); saveOffers(next); };
  const rows = compareOffers(list, form);
  const full = list.length >= MAX_OFFERS;
  const input = (key: keyof OfferDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={labelStyle}>{label}
      <input value={draft[key]} aria-invalid={!!errors[key]} onChange={e => update({ [key]: e.target.value })} style={{...field, borderColor: errors[key] ? '#dc2626' : '#d1d5db'}} {...props}/>
      {errors[key] && <span role="alert" style={errStyle}>{errors[key]}</span>}
    </label>
  );

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Compare offers" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '640px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Compare offers</h2>
          <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>Add up to {MAX_OFFERS} offers to compare estimated take-home side by side. Deductions use the percentages saved in the Salary estimator, so adjust them there to match your payslip. Offers stay on this device.</p>
        <form noValidate onSubmit={e => {
          e.preventDefault();
          if (full) return;
          const errs = validateOffer(draft);
          setErrors(errs);
          if (Object.keys(errs).length) return;
          commit(addOffer(list, draft));
          setDone(`Added ${draft.name.trim()}.`);
          setDraft(emptyOfferDraft());
        }}>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '10px'}}>
            {input('name', 'Offer name', { maxLength: 60, placeholder: 'e.g. Acme, Backend' })}
            {input('ctc', 'Yearly CTC (₹)', { type: 'text', inputMode: 'decimal' })}
            {input('variablePct', 'Variable pay (% of CTC)', { type: 'text', inputMode: 'decimal' })}
            {input('joiningDate', 'Joining date (optional)', { type: 'date' })}
            {input('noticeDays', 'Notice to serve (days)', { type: 'text', inputMode: 'numeric', maxLength: 3 })}
          </div>
          <button type="submit" disabled={full} style={{padding: '8px 18px', backgroundColor: full ? '#a5b4fc' : '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: full ? 'not-allowed' : 'pointer', fontSize: '14px', fontWeight: 600}}>Add offer</button>
          {full && <span style={{marginLeft: '10px', fontSize: '12px', color: '#64748b'}}>Offer limit reached. Remove one to add another.</span>}
          <div role="status" style={{fontSize: '13px', color: '#047857', marginTop: '6px'}}>{done}</div>
        </form>

        {list.length === 0 ? (
          <p style={{margin: '14px 0 0', fontSize: '13px', color: '#64748b', textAlign: 'center'}}>No offers yet. Add two or more to see which one pays more in hand.</p>
        ) : (
          <div style={{marginTop: '14px', overflowX: 'auto'}}>
            <table style={{borderCollapse: 'collapse', width: '100%', minWidth: '420px'}}>
              <caption style={{textAlign: 'left', fontSize: '13px', fontWeight: 700, color: '#1e293b', paddingBottom: '6px'}}>Offers compared</caption>
              <thead><tr>
                <th scope="col" style={cell}></th>
                {rows.map(r => <th scope="col" key={r.id} style={cell}>{r.name}{r.best && <span style={{display: 'block', fontSize: '11px', color: '#047857'}}>★ Highest take-home</span>}</th>)}
              </tr></thead>
              <tbody>
                <tr><th scope="row" style={cell}>Yearly CTC</th>{rows.map(r => <td key={r.id} style={cell}>{formatInr(r.ctc)}</td>)}</tr>
                <tr><th scope="row" style={cell}>Fixed pay / year</th>{rows.map(r => <td key={r.id} style={cell}>{formatInr(r.fixedYearly)}</td>)}</tr>
                <tr><th scope="row" style={cell}>Variable / year</th>{rows.map(r => <td key={r.id} style={cell}>{r.variableYearly ? formatInr(r.variableYearly) : '—'}</td>)}</tr>
                <tr><th scope="row" style={cell}>Take-home / month</th>{rows.map(r => <td key={r.id} style={{...cell, fontWeight: 700}}>{formatInr(r.netMonthly)}</td>)}</tr>
                <tr><th scope="row" style={cell}>Take-home / year</th>{rows.map(r => <td key={r.id} style={cell}>{formatInr(r.netYearly)}{rows.length > 1 && !r.best && <span style={{display: 'block', fontSize: '11px', color: '#b91c1c'}}>{formatInr(Math.abs(r.netVsBest))} less than the best</span>}</td>)}</tr>
                <tr><th scope="row" style={cell}>Joining</th>{rows.map(r => <td key={r.id} style={cell}>{joiningText(r)}</td>)}</tr>
                <tr><th scope="row" style={cell}>Notice to serve</th>{rows.map(r => <td key={r.id} style={cell}>{r.noticeDays ? `${r.noticeDays} days` : 'None'}</td>)}</tr>
                <tr><th scope="row" style={cell}></th>{rows.map(r => <td key={r.id} style={cell}><button type="button" aria-label={`Remove ${r.name}`} onClick={() => commit(removeOffer(list, r.id))} style={{background: 'none', border: 'none', color: '#b91c1c', cursor: 'pointer', padding: 0, fontSize: '12px', fontWeight: 600}}>Remove</button></td>)}</tr>
              </tbody>
            </table>
            {list.length === 1 && <p style={{fontSize: '12px', color: '#64748b', margin: '8px 0 0'}}>Add a second offer to compare.</p>}
            <p style={{fontSize: '12px', color: '#64748b', margin: '8px 0 0'}}>Estimates only. Take-home is worked out from fixed pay; variable pay is not guaranteed and is not taxed here. Real tax depends on your declarations and regime.</p>
            <div style={{display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px', flexWrap: 'wrap'}}>
              <button type="button" onClick={() => downloadText(`offer-comparison-${new Date().toISOString().slice(0, 10)}.csv`, offersToCsv(rows))} style={pill}>⬇ Export CSV</button>
              <button type="button" onClick={() => navigator.clipboard.writeText(offersToText(rows)).then(() => setCopied('Copied to clipboard.'), () => setCopied('Could not copy. Use Export CSV instead.'))} style={pill}>Copy as text</button>
              <span role="status" style={{fontSize: '12px', color: '#64748b'}}>{copied}</span>
            </div>
            <button type="button" onClick={() => onAsk('How do I negotiate a job offer?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>Ask in chat about negotiating an offer</button>
            {list.length >= 2 && <OfferDecisionSheet rows={rows} />}
          </div>
        )}
      </div>
    </div>
  );
}
