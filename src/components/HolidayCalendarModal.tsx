import { useState } from 'react';
import { daysUntil, monthsWithHolidays, untilLabel, upcomingHolidays } from '../utils/holidays';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function HolidayCalendarModal({ dark, onClose, onAsk }: Props) {
  const [month, setMonth] = useState<number | null>(null);
  const today = new Date();
  const list = upcomingHolidays(month, today);
  const months = monthsWithHolidays(today);

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Holiday calendar" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Holiday calendar</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>Sample company holidays. Leave requests skip these dates; check the HR portal for your official list and regional holidays.</p>
        <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Month
          <select value={month ?? ''} onChange={e => setMonth(e.target.value ? Number(e.target.value) : null)}
            style={{display: 'block', width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px', marginBottom: '12px'}}>
            <option value="">All upcoming</option>
            {months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}
          </select>
        </label>
        {list.length === 0 ? (
          <p role="status" style={{fontSize: '13px', color: '#64748b', margin: 0}}>
            {month === null ? 'No upcoming holidays in the calendar.' : `No holidays in ${MONTHS[month - 1]}.`}
          </p>
        ) : (
          <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
            {list.map(h => {
              const [y, m, d] = h.date.split('-').map(Number);
              const weekday = new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long' });
              return (
                <li key={h.date} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', color: '#334155'}}>
                  <div><strong>{h.name}</strong><div style={{color: '#64748b'}}>{weekday}, {h.date}</div></div>
                  <span style={{color: '#4f46e5', fontWeight: 600, whiteSpace: 'nowrap'}}>{untilLabel(daysUntil(h.date, today))}</span>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" onClick={() => onAsk('What are the company holidays?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '12px', fontSize: '13px'}}>Ask in chat about holidays</button>
      </div>
    </div>
  );
}
