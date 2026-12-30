import { useState } from 'react';
import { addCriterion, decisionText, loadSheet, rankOffers, removeCriterion, saveSheet, setRating, setWeight, validateCriterion } from '../utils/offerDecision';
import type { DecisionSheet } from '../utils/offerDecision';
import type { OfferRow } from '../utils/offers';

const cell = {padding: '6px 8px', textAlign: 'left', borderBottom: '1px solid #e2e8f0', fontSize: '13px', verticalAlign: 'middle'} as const;
const select = {padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '13px', background: 'white'} as const;
const pill = {background: 'none', border: '1px solid #d1d5db', borderRadius: '999px', color: '#475569', cursor: 'pointer', padding: '3px 10px', fontSize: '12px'} as const;

/** Weighted decision sheet shown under the offer comparison table (needs two or more offers). */
export default function OfferDecisionSheet({ rows }: { rows: OfferRow[] }) {
  const [sheet, setSheet] = useState<DecisionSheet>(loadSheet);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const commit = (next: DecisionSheet) => { setSheet(next); saveSheet(next); setCopied(''); };
  const ranked = rankOffers(rows, sheet);
  const nameOf = (id: string) => rows.find(r => r.id === id)?.name ?? '';

  return (
    <section aria-label="Offer decision sheet" style={{marginTop: '18px', borderTop: '1px solid #e2e8f0', paddingTop: '14px'}}>
      <h3 style={{margin: '0 0 4px', fontSize: '16px'}}>Decision sheet</h3>
      <p style={{margin: '0 0 10px', fontSize: '12px', color: '#64748b'}}>Rate each offer from 1 (poor) to 5 (great) on what matters to you and set how much each criterion counts. Take-home is scored from the table above. Criteria you leave unrated are skipped for that offer.</p>
      <div style={{overflowX: 'auto'}}>
        <table style={{borderCollapse: 'collapse', width: '100%', minWidth: '420px'}}>
          <caption style={{position: 'absolute', left: '-9999px'}}>Rate each offer per criterion</caption>
          <thead><tr>
            <th scope="col" style={cell}>Criterion</th>
            <th scope="col" style={cell}>Weight</th>
            {rows.map(r => <th scope="col" key={r.id} style={cell}>{r.name}</th>)}
            <th scope="col" style={cell}><span style={{position: 'absolute', left: '-9999px'}}>Remove</span></th>
          </tr></thead>
          <tbody>
            {sheet.criteria.map(c => (
              <tr key={c.id}>
                <th scope="row" style={cell}>{c.label}</th>
                <td style={cell}>
                  <select aria-label={`Weight for ${c.label}`} value={c.weight} onChange={e => commit(setWeight(sheet, c.id, Number(e.target.value)))} style={select}>
                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </td>
                {rows.map(r => (
                  <td key={r.id} style={cell}>
                    <select aria-label={`${c.label} rating for ${r.name}`} value={sheet.ratings[r.id]?.[c.id] ?? ''}
                      onChange={e => commit(setRating(sheet, r.id, c.id, e.target.value === '' ? null : Number(e.target.value)))} style={select}>
                      <option value="">–</option>
                      {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </td>
                ))}
                <td style={cell}><button type="button" aria-label={`Remove criterion ${c.label}`} onClick={() => commit(removeCriterion(sheet, c.id))} style={{background: 'none', border: 'none', color: '#b91c1c', cursor: 'pointer', fontSize: '16px', padding: 0}}>×</button></td>
              </tr>
            ))}
            <tr><th scope="row" style={cell}>Take-home <span style={{fontWeight: 400, color: '#64748b'}}>(auto)</span></th><td style={cell}>3</td>
              {rows.map(r => <td key={r.id} style={cell}>{(5 * r.netYearly / Math.max(1, ...rows.map(x => x.netYearly))).toFixed(1)}</td>)}<td style={cell}></td></tr>
          </tbody>
        </table>
      </div>
      {sheet.criteria.length === 0 && <p style={{fontSize: '12px', color: '#64748b', margin: '6px 0 0'}}>No criteria yet, so the score is take-home only. Add one below.</p>}
      <form noValidate onSubmit={e => {
        e.preventDefault();
        const err = validateCriterion(label, sheet.criteria);
        setError(err);
        if (err) return;
        commit(addCriterion(sheet, label));
        setLabel('');
      }} style={{display: 'flex', gap: '8px', alignItems: 'flex-start', flexWrap: 'wrap', marginTop: '10px'}}>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>New criterion
          <input value={label} maxLength={40} aria-invalid={!!error} onChange={e => { setLabel(e.target.value); setError(''); }} placeholder="e.g. Commute"
            style={{display: 'block', padding: '6px 8px', border: `1px solid ${error ? '#dc2626' : '#d1d5db'}`, borderRadius: '8px', fontSize: '13px', marginTop: '3px'}}/>
          {error && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', marginTop: '3px'}}>{error}</span>}
        </label>
        <button type="submit" style={{...pill, marginTop: '21px'}}>Add criterion</button>
      </form>

      <h4 style={{margin: '16px 0 6px', fontSize: '14px'}}>Ranking</h4>
      <ol aria-label="Ranked offers" style={{listStyle: 'none', margin: 0, padding: 0}}>
        {ranked.map(r => (
          <li key={r.id} style={{marginBottom: '8px'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', fontSize: '13px'}}>
              <span><strong>#{r.rank}</strong> {nameOf(r.id)}{r.rank === 1 && ranked.length > 1 && ranked.filter(x => x.rank === 1).length === 1 && <span style={{color: '#047857'}}> ★ Top choice</span>}</span>
              <span><strong>{r.score}</strong>/100 <span style={{color: '#64748b', fontSize: '11px'}}>({r.rated} of {r.total} rated)</span></span>
            </div>
            <div role="presentation" style={{height: '6px', background: '#e2e8f0', borderRadius: '999px', marginTop: '3px'}}>
              <div style={{height: '6px', width: `${r.score}%`, background: r.rank === 1 ? '#4f46e5' : '#a5b4fc', borderRadius: '999px'}}/>
            </div>
          </li>
        ))}
      </ol>
      <p style={{fontSize: '12px', color: '#64748b', margin: '4px 0 8px'}}>A guide for your own thinking, not advice. Scores with few ratings are less reliable.</p>
      <button type="button" onClick={() => navigator.clipboard.writeText(decisionText(ranked, sheet)).then(() => setCopied('Copied to clipboard.'), () => setCopied('Could not copy.'))} style={pill}>Copy verdict</button>
      <span role="status" style={{marginLeft: '8px', fontSize: '12px', color: '#64748b'}}>{copied}</span>
    </section>
  );
}
