interface Props {
  dark: boolean;
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ['Enter', 'Send your message'],
  ['↑ / ↓', 'In an empty message box: recall your earlier messages'],
  ['Esc', 'Close the search bar, then a dialog, then the chat'],
  ['Enter / Shift+Enter', 'In conversation search: next / previous match'],
  ['Tab / Shift+Tab', 'Move between controls (stays inside an open dialog)'],
  ['Ctrl/⌘ + K', 'Find anything: help topics, pins, tickets, applications, saved chats'],
  ['?', 'Show this list (when you are not typing)'],
];

export default function ShortcutsModal({ dark, onClose }: Props) {
  return (
    <div data-dm-modal role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className={dark ? 'dm-dark-modal' : undefined} style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000
    }}>
      <div style={{backgroundColor: 'white', borderRadius: '12px', padding: '24px', maxWidth: '460px', width: '90%', maxHeight: '85vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px'}}>
          <h2 style={{margin: 0, fontSize: '20px', fontWeight: 'bold'}}>Keyboard shortcuts</h2>
          <button aria-label="Close" onClick={() => onClose()} style={{background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280'}}>×</button>
        </div>
        <dl style={{margin: 0}}>
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys} style={{display: 'flex', gap: '12px', alignItems: 'baseline', padding: '8px 0', borderBottom: '1px solid #f1f5f9'}}>
              <dt style={{flex: '0 0 150px'}}><kbd style={{padding: '2px 8px', border: '1px solid #d1d5db', borderBottomWidth: '2px', borderRadius: '6px', backgroundColor: '#f8fafc', fontSize: '12px', fontWeight: 600, color: '#1e293b'}}>{keys}</kbd></dt>
              <dd style={{margin: 0, fontSize: '13px', color: '#475569'}}>{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
