import { STORAGE_LABEL, type Ticket } from '../utils/tickets';

interface Props {
  dark: boolean;
  tickets: Ticket[];
  onClose: () => void;
  onRemove: (id: string) => void;
}

export default function MyTicketsModal({ dark, tickets, onClose, onRemove }: Props) {
  return (
      <div data-dm-modal role="dialog" aria-modal="true" aria-label="My tickets" className={dark ? 'dm-dark-modal' : undefined} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
      }}>
        <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
            <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>My tickets</h2>
            <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
          </div>
          {tickets.length === 0 ? (
            <p role="status" style={{color: '#64748b', fontSize: '14px'}}>No tickets yet. If an answer doesn't help, choose "No" and we'll create one.</p>
          ) : tickets.map((t) => (
            <div key={t.id} style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '12px 14px', marginBottom: '10px'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center'}}>
                <span style={{fontWeight: 700, fontSize: '14px'}}>{t.id}</span>
                <span style={{fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '999px', backgroundColor: t.storage === 'saved' ? '#dcfce7' : '#fef3c7', color: t.storage === 'saved' ? '#166534' : '#92400e'}}>{STORAGE_LABEL[t.storage]}</span>
              </div>
              <div style={{fontSize: '12px', color: '#64748b', margin: '2px 0 8px'}}>
                {new Date(t.createdAt).toLocaleString()} · {t.mode === 'recruitment' ? 'Recruitment' : 'Employee help'}
              </div>
              {t.summary && <div style={{fontSize: '13px', color: '#475569', marginBottom: '4px'}}><strong>Asked:</strong> {t.summary.length > 120 ? t.summary.slice(0, 120) + '…' : t.summary}</div>}
              {t.feedback && <div style={{fontSize: '13px', color: '#475569', marginBottom: '8px'}}><strong>Your note:</strong> {t.feedback.length > 160 ? t.feedback.slice(0, 160) + '…' : t.feedback}</div>}
              <button onClick={() => onRemove(t.id)} style={{padding: '4px 10px', backgroundColor: 'white', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 600}}>Remove from this list</button>
            </div>
          ))}
        </div>
      </div>
  );
}
