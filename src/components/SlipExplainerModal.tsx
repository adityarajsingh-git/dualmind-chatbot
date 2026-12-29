import { useState } from 'react';
import { MAX_SLIP_CHARS, explainSlip } from '../utils/slipExplainer';
import type { SlipResult } from '../utils/slipExplainer';
import { formatInr } from '../utils/payroll';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const SAMPLE = `Earnings
Basic 50000
HRA 20000
Special Allowance 30000
Deductions
PF 6000
Professional Tax 200
TDS 8800
Net Pay 85000`;

const KIND_LABEL = { earning: 'Pay', deduction: 'Deduction', info: 'Info only', unknown: 'Unknown' } as const;
const KIND_COLOR = { earning: '#15803d', deduction: '#b91c1c', info: '#64748b', unknown: '#b45309' } as const;

export default function SlipExplainerModal({ dark, onClose, onAsk }: Props) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<SlipResult | null>(null);
  const empty = result !== null && result.lines.length === 0;
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Salary slip explainer" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '560px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Salary slip explainer</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 10px', fontSize: '13px', color: '#64748b'}}>Type or paste the lines of your payslip, one per line (for example “Basic 50000”). Add “Earnings” and “Deductions” headings if you can. Nothing is stored or sent anywhere.</p>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>
          Payslip lines
          <textarea value={text} maxLength={MAX_SLIP_CHARS} rows={8} placeholder={SAMPLE}
            onChange={e => { setText(e.target.value); setResult(null); }}
            style={{width: '100%', boxSizing: 'border-box', marginTop: '3px', padding: '8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '13px', fontFamily: 'monospace', resize: 'vertical'}} />
        </label>
        <div style={{display: 'flex', gap: '8px', margin: '10px 0 4px', flexWrap: 'wrap'}}>
          <button type="button" onClick={() => setResult(explainSlip(text))} style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Explain</button>
          <button type="button" onClick={() => { setText(SAMPLE); setResult(null); }} style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Use a sample</button>
          <button type="button" onClick={() => { setText(''); setResult(null); }} style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Clear</button>
        </div>
        <div role="status">
          {empty && (
            <p style={{margin: '10px 0 0', padding: '10px', fontSize: '13px', color: '#334155', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
              We found no lines ending in an amount. Write each component on its own line, like “HRA 20000”.
            </p>
          )}
          {result && !empty && (
            <div style={{marginTop: '12px'}}>
              <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px'}}>
                {result.lines.map((l, i) => (
                  <li key={i} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px'}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#1f2937'}}>
                      <span style={{overflowWrap: 'anywhere'}}>{l.name}</span>
                      <span>{formatInr(l.amount)}</span>
                    </div>
                    <div style={{fontSize: '11px', fontWeight: 700, color: KIND_COLOR[l.kind]}}>{KIND_LABEL[l.kind]}</div>
                    {l.text && <div style={{fontSize: '12px', color: '#475569', marginTop: '2px'}}>{l.text}</div>}
                  </li>
                ))}
              </ul>
              <div style={{marginTop: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', color: '#334155'}}>
                <div>Pay: {formatInr(result.earnings)}</div>
                <div>Deductions: {formatInr(result.deductions)}</div>
                <div style={{fontWeight: 700, color: '#1e293b'}}>Take-home from these lines: {formatInr(result.computedNet)}</div>
                {result.stated.net !== null && <div>Net pay on your slip: {formatInr(result.stated.net)}</div>}
              </div>
              {result.warnings.map((w, i) => <p key={i} role="alert" style={{margin: '8px 0 0', fontSize: '12px', color: '#b45309'}}>{w}</p>)}
              {result.skipped.length > 0 && <p style={{margin: '8px 0 0', fontSize: '12px', color: '#64748b'}}>Ignored lines without an amount: {result.skipped.join('; ')}</p>}
              <p style={{margin: '8px 0 0', fontSize: '12px', color: '#64748b'}}>General explanations only. Your company’s slip may name or treat components differently, so confirm with HR.</p>
              <button type="button" onClick={() => onAsk('Who do I contact if my salary slip looks wrong?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>Ask in chat if something looks wrong</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
