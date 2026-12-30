import { useState } from 'react';
import { leaveDaysInMonth, monthGrid, shiftMonth } from '../utils/leaveCalendar';
import { loadLeaveRequests } from '../utils/leaveRequests';
import { daysUntil, monthsWithHolidays, untilLabel, upcomingHolidays } from '../utils/holidays';

interface Props {
  dark: boolean;
  onClose: () => void;
  onAsk: (question: string) => void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function HolidayCalendarModal({ dark, onClose, onAsk }: Props) {
  const [month, setMonth] = useState<number | null>(null);
  const [view, setView] = useState<'list' | 'grid'>('list');
  const today = new Date();
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 });
  const [requests] = useState(loadLeaveRequests);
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
        <div role="group" aria-label="View" style={{display: 'flex', gap: '6px', marginBottom: '12px'}}>
          {([['list', 'Holiday list'], ['grid', 'My calendar']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}
              style={{flex: 1, padding: '6px 8px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', borderRadius: '8px', border: '1px solid #c7d2fe', background: view === k ? '#4f46e5' : 'white', color: view === k ? 'white' : '#4f46e5'}}>{label}</button>
          ))}
        </div>
        {view === 'grid' && <MonthGrid cursor={cursor} setCursor={setCursor} requests={requests} />}
        {view === 'list' && <label style={{fontSize: '12px', fontWeight: 600, color: '#374151'}}>Month
          <select value={month ?? ''} onChange={e => setMonth(e.target.value ? Number(e.target.value) : null)}
            style={{display: 'block', width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: '8px', fontSize: '14px', boxSizing: 'border-box', marginTop: '3px', marginBottom: '12px'}}>
            <option value="">All upcoming</option>
            {months.map(m => <option key={m} value={m}>{MONTHS[m - 1]}</option>)}
          </select>
        </label>}
        {view === 'list' && (list.length === 0 ? (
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
        ))}
        <button type="button" onClick={() => onAsk('What are the company holidays?')} style={{background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 600, padding: 0, marginTop: '12px', fontSize: '13px'}}>Ask in chat about holidays</button>
      </div>
    </div>
  );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function MonthGrid({ cursor, setCursor, requests }: { cursor: { year: number; month: number }; setCursor: (c: { year: number; month: number }) => void; requests: ReturnType<typeof loadLeaveRequests> }) {
  const weeks = monthGrid(cursor.year, cursor.month, requests);
  const days = leaveDaysInMonth(cursor.year, cursor.month, requests);
  const nav = { background: 'none', border: '1px solid #d1d5db', borderRadius: '8px', padding: '4px 10px', cursor: 'pointer', fontSize: '14px' } as const;
  return (
    <div>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px'}}>
        <button type="button" aria-label="Previous month" style={nav} onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, -1))}>‹</button>
        <strong aria-live="polite" style={{fontSize: '14px'}}>{MONTHS[cursor.month - 1]} {cursor.year}</strong>
        <button type="button" aria-label="Next month" style={nav} onClick={() => setCursor(shiftMonth(cursor.year, cursor.month, 1))}>›</button>
      </div>
      <div role="table" aria-label={`${MONTHS[cursor.month - 1]} ${cursor.year}`} style={{display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '3px', textAlign: 'center', fontSize: '12px'}}>
        {WEEKDAYS.map(w => <div key={w} role="columnheader" style={{fontWeight: 600, color: '#64748b'}}>{w}</div>)}
        {weeks.flat().map(c => {
          const bg = c.leave ? '#e0e7ff' : c.holiday ? '#fef3c7' : c.weekend ? '#f1f5f9' : 'white';
          const label = [c.date, c.holiday, c.leave ? `${c.leave.half ? 'half day ' : ''}leave` : c.weekend ? 'weekend' : ''].filter(Boolean).join(', ');
          return (
            <div key={c.date} role="cell" aria-label={label} title={c.holiday ?? undefined} style={{padding: '6px 0', borderRadius: '6px', border: `1px solid ${c.leave ? '#818cf8' : '#e2e8f0'}`, background: bg, color: c.inMonth ? '#334155' : '#cbd5e1', fontWeight: c.leave || c.holiday ? 700 : 400}}>
              {c.day}{c.leave?.half ? '½' : ''}
            </div>
          );
        })}
      </div>
      <p style={{margin: '10px 0 0', fontSize: '12px', color: '#64748b'}}>
        <span style={{background: '#e0e7ff', padding: '0 6px', borderRadius: '4px'}}>Leave</span>{' '}
        <span style={{background: '#fef3c7', padding: '0 6px', borderRadius: '4px'}}>Holiday</span>{' '}
        <span style={{background: '#f1f5f9', padding: '0 6px', borderRadius: '4px'}}>Weekend</span>
      </p>
      <p role="status" style={{margin: '6px 0 0', fontSize: '13px', color: '#334155'}}>
        {days > 0 ? `${days} leave ${days === 1 ? 'day' : 'days'} in ${MONTHS[cursor.month - 1]} (weekends and holidays not counted).` : requests.some(r => r.status === 'requested') ? `No leave requested in ${MONTHS[cursor.month - 1]}.` : 'No leave requested yet. Use "Request leave" to add some.'}
      </p>
    </div>
  );
}
