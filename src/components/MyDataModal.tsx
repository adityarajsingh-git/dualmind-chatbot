import { useRef, useState } from 'react';
import { BACKUP_NUDGE_DAYS, backupStatus, buildBackup, deleteOld, findOld, formatBytes, markBackupDone, OLD_DAYS, parseBackup, restoreBackup, summarize, wipeAll } from '../utils/myData';

interface Props {
  dark: boolean;
  onClose: () => void;
  /** Called after restore / delete: App state is loaded lazily from storage, so a reload is the clean way to pick it up */
  onReload: () => void;
  /** Called after "Delete old items": App's in-memory lists are stale until the page reloads */
  onChanged: () => void;
}

const btn = (color: string, border: string): React.CSSProperties => ({
  padding: '8px 14px', backgroundColor: 'white', color, border: `1px solid ${border}`, borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600,
});

export default function MyDataModal({ dark, onClose, onReload, onChanged }: Props) {
  const [rows, setRows] = useState(summarize);
  const [old, setOld] = useState(() => findOld());
  const [cleaned, setCleaned] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [backup, setBackup] = useState(() => backupStatus());
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const oldTotal = old.reduce((n, o) => n + o.count, 0);
  const cleanOld = () => {
    const n = deleteOld();
    setCleaned(n);
    setRows(summarize());
    setOld(findOld());
    if (n > 0) onChanged();
  };
  const total = rows.reduce((n, r) => n + r.bytes, 0);

  const download = () => {
    const url = URL.createObjectURL(new Blob([buildBackup()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `dualmind-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    markBackupDone();
    setBackup(backupStatus());
    setRows(summarize());
    setSaved(true);
  };

  const restore = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ''; // same file can be picked again
    if (!file) return;
    setError('');
    const parsed = parseBackup(await file.text().catch(() => ''));
    if (!parsed.ok) { setError(parsed.error); return; }
    if (!restoreBackup(parsed.entries)) { setError('Your browser blocked saving the data. Nothing was fully restored.'); return; }
    onReload();
  };

  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="My data" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '480px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>🗂 My data</h2>
          <button aria-label="Close" onClick={onClose} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <p style={{fontSize: '13px', color: '#64748b', margin: '0 0 12px', lineHeight: 1.5}}>
          Everything below is stored only in this browser. Backups never include your AI API key.
        </p>

        {backup.due && (
          <div role="status" style={{border: '1px solid #fcd34d', borderRadius: '10px', padding: '10px 12px', margin: '0 0 12px', fontSize: '13px', backgroundColor: '#fffbeb', color: '#92400e'}}>
            <p style={{margin: '0 0 8px'}}>
              {backup.daysSince === null ? 'You have not downloaded a backup yet.' : `Your last backup was ${backup.daysSince} days ago.`} Everything here lives only in this browser; a backup protects it if you clear site data or switch device (nudge after {BACKUP_NUDGE_DAYS} days).
            </p>
            <button onClick={download} style={btn('#1d4ed8', '#93c5fd')}>Download backup now</button>
          </div>
        )}
        {saved && !backup.due && <p role="status" style={{margin: '0 0 12px', fontSize: '13px', color: '#166534'}}>Backup downloaded. We will remind you again in {BACKUP_NUDGE_DAYS} days.</p>}

        {rows.length === 0 ? (
          <p role="status" style={{color: '#64748b', fontSize: '14px'}}>Nothing is stored yet. You can still restore a backup.</p>
        ) : (
          <ul aria-label="Stored data" style={{listStyle: 'none', padding: 0, margin: '0 0 12px'}}>
            {rows.map((r) => (
              <li key={r.key} style={{display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '8px 0', borderBottom: '1px solid #e5e7eb', fontSize: '14px'}}>
                <span>{r.label}{r.count !== null && <span style={{color: '#64748b'}}> · {r.count} {r.count === 1 ? 'item' : 'items'}</span>}</span>
                <span style={{color: '#64748b', whiteSpace: 'nowrap'}}>{formatBytes(r.bytes)}</span>
              </li>
            ))}
            <li style={{display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: '13px', fontWeight: 700}}>
              <span>Total</span><span>{formatBytes(total)}</span>
            </li>
          </ul>
        )}

        {(oldTotal > 0 || cleaned !== null) && (
          <div style={{border: '1px solid #e5e7eb', borderRadius: '10px', padding: '10px 12px', margin: '0 0 12px', fontSize: '13px', backgroundColor: '#f8fafc'}}>
            {oldTotal > 0 ? (
              <>
                <p style={{margin: '0 0 8px', color: '#334155'}}>
                  Older than {OLD_DAYS} days: {old.map((o) => `${o.label} ${o.count}`).join(', ')}. Pinned chats are kept.
                </p>
                <button onClick={cleanOld} style={btn('#b45309', '#fcd34d')}>Delete old items ({oldTotal})</button>
              </>
            ) : (
              <p role="status" style={{margin: 0, color: '#166534'}}>Deleted {cleaned} old {cleaned === 1 ? 'item' : 'items'}. The page will refresh when you close this window.</p>
            )}
          </div>
        )}

        {error && <p role="alert" style={{color: '#dc2626', fontSize: '13px', margin: '0 0 12px'}}>{error}</p>}

        <div style={{display: 'flex', gap: '8px', flexWrap: 'wrap'}}>
          <button onClick={download} disabled={rows.length === 0} style={{...btn('#1d4ed8', '#93c5fd'), opacity: rows.length === 0 ? 0.5 : 1}}>Download backup</button>
          <button onClick={() => fileRef.current?.click()} style={btn('#4f46e5', '#c7d2fe')}>Restore from backup…</button>
          <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Backup file" hidden onChange={(e) => restore(e.target.files?.[0])} />
        </div>
        <p style={{fontSize: '12px', color: '#94a3b8', margin: '8px 0 16px'}}>Restoring replaces your current chats, tickets and applications, then reloads the page.</p>

        {confirmWipe ? (
          <div role="alertdialog" aria-label="Confirm delete" style={{border: '1px solid #fca5a5', borderRadius: '10px', padding: '12px', backgroundColor: '#fef2f2'}}>
            <p style={{margin: '0 0 10px', fontSize: '13px', color: '#991b1b'}}>Delete all DualMind data from this browser, including your saved AI API key? This cannot be undone.</p>
            <div style={{display: 'flex', gap: '8px'}}>
              <button onClick={() => { wipeAll(); onReload(); }} style={{...btn('white', '#dc2626'), backgroundColor: '#dc2626'}}>Yes, delete everything</button>
              <button onClick={() => setConfirmWipe(false)} style={btn('#475569', '#cbd5e1')}>Keep my data</button>
            </div>
          </div>
        ) : (
          <button onClick={() => setConfirmWipe(true)} disabled={rows.length === 0} style={{...btn('#dc2626', '#fca5a5'), opacity: rows.length === 0 ? 0.5 : 1}}>Delete all my data…</button>
        )}
      </div>
    </div>
  );
}
