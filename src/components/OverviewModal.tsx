import { useState } from 'react';
import { agendaIcs, buildAgenda } from '../utils/agenda';
import { downloadText } from '../utils/exportFile';
import { loadClaims } from '../utils/claims';
import { loadExitForm } from '../utils/exitPlan';
import { loadLeaveRequests } from '../utils/leaveRequests';
import { loadProbationForm } from '../utils/probation';
import { loadHandover } from '../utils/handover';
import { loadOnboarding } from '../utils/onboarding';
import { buildOverview } from '../utils/overview';
import type { OverviewAction } from '../utils/overview';
import type { Application } from '../utils/applications';
import type { Ticket } from '../utils/tickets';

interface Props {
  dark: boolean;
  applications: Application[];
  tickets: Ticket[];
  onClose: () => void;
  /** Close this modal and open the place where the row can be handled */
  onGo: (action: OverviewAction) => void;
}

export default function OverviewModal({ dark, applications, tickets, onClose, onGo }: Props) {
  // Leave, claims and onboarding live in storage (their modals own them), so read them fresh each time this opens.
  const leaveRequests = loadLeaveRequests();
  const exitPlan = loadExitForm();
  const probation = loadProbationForm();
  const items = buildOverview({ applications, tickets, leaveRequests, claims: loadClaims(), handover: loadHandover(), onboardingDone: loadOnboarding(), exitPlan, probation });
  const [withHolidays, setWithHolidays] = useState(true);
  const agenda = buildAgenda({ applications, leaveRequests, exitPlan, probation, includeHolidays: withHolidays });
  const hasPersonal = items.some((i) => i.id !== 'holiday');

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="My overview" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>My overview</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{margin: '0 0 12px', fontSize: '13px', color: '#64748b'}}>What you have in flight, gathered from the tools in this chat. Nothing leaves this device.</p>

        {!hasPersonal && (
          <p style={{fontSize: '13px', color: '#334155', margin: '0 0 12px', padding: '10px', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '10px'}}>
            Nothing in flight yet. Apply to a role, request leave, log an expense claim or raise a ticket and it shows up here.
          </p>
        )}
        <ul style={{listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {items.map((i) => (
            <li key={i.id} style={{border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', display: 'flex', gap: '10px', alignItems: 'flex-start'}}>
              <span aria-hidden="true" style={{fontSize: '20px', lineHeight: '24px'}}>{i.icon}</span>
              <div style={{flex: 1, minWidth: 0}}>
                <div style={{fontWeight: 600, fontSize: '14px', color: '#1f2937', overflowWrap: 'anywhere'}}>{i.title}</div>
                <div style={{fontSize: '12px', color: '#64748b', overflowWrap: 'anywhere'}}>{i.detail}</div>
                <button type="button" onClick={() => onGo(i.action)} style={{background: 'none', border: 'none', padding: '4px 0 0', cursor: 'pointer', fontSize: '12px', color: '#4f46e5', fontWeight: 600}}>{i.cta}</button>
              </div>
            </li>
          ))}
        </ul>
        <div style={{marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0'}}>
          <div style={{fontWeight: 600, fontSize: '14px', color: '#1f2937'}}>Add to my calendar</div>
          <p style={{margin: '2px 0 8px', fontSize: '12px', color: '#64748b'}}>One .ics file with your upcoming interviews, requested leave, probation milestones{withHolidays ? ', holidays' : ''} and last working day. Open it in Google, Apple or Outlook calendar.</p>
          <label style={{display: 'flex', gap: '6px', alignItems: 'center', fontSize: '13px', color: '#374151', marginBottom: '8px', cursor: 'pointer'}}>
            <input type="checkbox" checked={withHolidays} onChange={(e) => setWithHolidays(e.target.checked)} /> Include company holidays (sample list)
          </label>
          <button type="button" disabled={agenda.length === 0} onClick={() => { const ics = agendaIcs(agenda); if (ics) downloadText('dualmind-agenda.ics', ics, 'text/calendar;charset=utf-8'); }}
            style={{padding: '8px 14px', backgroundColor: agenda.length === 0 ? '#e5e7eb' : '#4f46e5', color: agenda.length === 0 ? '#6b7280' : 'white', border: 'none', borderRadius: '8px', cursor: agenda.length === 0 ? 'not-allowed' : 'pointer', fontSize: '13px', fontWeight: 600}}>
            Download calendar ({agenda.length} {agenda.length === 1 ? 'event' : 'events'})
          </button>
          {agenda.length === 0 && <span style={{marginLeft: '8px', fontSize: '12px', color: '#64748b'}}>Nothing dated ahead yet.</span>}
        </div>
      </div>
    </div>
  );
}
