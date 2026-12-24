import { useState } from 'react';
import { PAYROLL_FIELDS, calculatePayroll, clearPayrollForm, defaultPayrollForm, formatInr, loadPayrollForm, savePayrollForm, validatePayrollForm } from '../utils/payroll';
import type { PayrollForm, PayrollResult } from '../utils/payroll';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

export default function PayrollModal({ dark, onClose, onAsk }: Props) {
  const [form, setForm] = useState<PayrollForm>(loadPayrollForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<PayrollResult | null>(null);
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Salary estimator" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <form noValidate onSubmit={e => {
        e.preventDefault();
        const errs = validatePayrollForm(form);
        setErrors(errs);
        setResult(Object.keys(errs).length ? null : calculatePayroll(form));
      }} style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '520px', width: '90%', maxHeight: '90vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Salary estimator</h2>
          <button type="button" aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 14px', fontSize: '13px', color: '#64748b'}}>See roughly what reaches your bank account. Change the percentages to match your payslip; the defaults are only common values. Your numbers are remembered on this device.</p>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '12px'}}>
          {PAYROLL_FIELDS.map(f => {
            const err = errors[f.key];
            return (
              <label key={f.key} style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>
                {f.label}
                <input type="text" inputMode="decimal" value={form[f.key]} aria-invalid={!!err}
                  onChange={e => { const v = e.target.value; setForm(prev => { const next = { ...prev, [f.key]: v }; savePayrollForm(next); return next; }); setResult(null); }}
                  style={{width: '100%', padding: '7px 8px', border: '1px solid', borderColor: err ? '#dc2626' : '#d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px'}}/>
                {err && <span role="alert" style={{display: 'block', color: '#dc2626', fontSize: '11px', fontWeight: 500, marginTop: '3px'}}>{err}</span>}
              </label>
            );
          })}
        </div>
        <div style={{display: 'flex', gap: '8px', marginBottom: '4px'}}>
          <button type="submit" style={{padding: '8px 18px', backgroundColor: '#4f46e5', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Estimate</button>
          <button type="button" onClick={() => { setForm(defaultPayrollForm()); clearPayrollForm(); setErrors({}); setResult(null); }} style={{padding: '8px 18px', backgroundColor: 'white', color: '#4f46e5', border: '1px solid #c7d2fe', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 600}}>Reset</button>
        </div>
        <div role="status">
          {result && (
            <div style={{marginTop: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', fontSize: '13px', color: '#334155'}}>
              <div>Gross pay: {formatInr(result.gross)} / month</div>
              {result.deductions.map(d => <div key={d.label}>− {d.label}: {formatInr(d.monthly)}</div>)}
              <div style={{fontWeight: 700, color: '#1e293b', marginTop: '6px'}}>Estimated take-home: {formatInr(result.netMonthly)} / month</div>
              <div>About {formatInr(result.netYearly)} a year.</div>
              <div style={{fontSize: '12px', color: '#64748b', marginTop: '6px'}}>This is an estimate, not your payslip. Real tax depends on your declarations and regime.</div>
              <button type="button" onClick={() => onAsk('How do I submit my tax-saving declarations?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '6px', fontSize: '13px'}}>Ask in chat about tax declarations</button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
