import { useApp } from '../context/AppContext';
import { CommandPalette } from './CommandPalette';
import styles from './LeftSidebar.module.css';

function statusColor(status: string) {
  switch (status) {
    case 'completed': return 'var(--lia-completed)';
    case 'failed': return 'var(--lia-failed)';
    case 'running': return 'var(--lia-running)';
    case 'queued': return 'var(--lia-queued)';
    default: return 'var(--lia-text-sub)';
  }
}

export function LeftSidebar() {
  const {
    sessionId,
    setSessionId,
    theme,
    setTheme,
    toggleFocusHighlight,
    focusHighlight,
    tasks,
    fetchTasks,
    setActiveTask,
    activeTaskId,
    commandOpen,
    openCommand
  } = useApp();

  const handleNewConversation = () => {
    const sid = 'lia_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    setSessionId(sid);
    setActiveTask(null);
  };

  return (
    <aside className={styles.root} role="navigation" aria-label="Navigazione principale">
      <div className={styles.section}>
        <div className={styles.brand} role="banner" aria-label="Brand LIA">
          <div className={styles.mark} aria-hidden="true">
            <svg viewBox="0 0 32 32" width="26" height="26" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M4 4 L24 4 M28 4 L28 24 M28 28 L4 28 L4 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              <circle cx="24" cy="8" r="3" fill="currentColor" />
            </svg>
          </div>
          <div className={styles.wordmark}>
            <div className={styles.name}>LIA</div>
            <div className={styles.tagline}>Agent Orchestrator</div>
          </div>
        </div>
        <div className={styles.sessionBox}>
          <label className={styles.label}>Sessione attiva</label>
          <div className={styles.sessionId}>{sessionId}</div>
          <button className={styles.btn} onClick={handleNewConversation}>
            Nuova conversazione
          </button>
        </div>
      </div>

      <div className={styles.section}>
        <label className={styles.label}>Conversazioni</label>
        <button className={styles.refresh} onClick={fetchTasks} aria-label="Aggiorna lista conversazioni">↻</button>
        <div className={styles.list}>
          {tasks.length === 0 ? (
            <div className={styles.empty}>Nessuna conversazione</div>
          ) : (
            tasks.map(t => (
              <button
                key={t.id}
                className={styles.row + ' ' + (activeTaskId === t.id ? styles.active : '')}
                onClick={() => setActiveTask(t.id)}
                title={t.task}
              >
                <span className={styles.dot} style={{ color: statusColor(t.status || '') }} />
                <div className={styles.meta}>
                  <div className={styles.title}>{t.task}</div>
                  <div className={styles.sub}>{t.sessionId}</div>
                </div>
                <span className={styles.badge}>{t.status || '—'}</span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className={styles.section}>
        <div className={styles.themeRow}>
          <label className={styles.label}>Tema</label>
          <select className={styles.select} value={theme} onChange={e => setTheme(e.target.value as any)} aria-label="Scegli tema">
            <option value="dark">Scuro</option>
            <option value="light">Chiaro</option>
            <option value="auto">Automatico</option>
          </select>
        </div>
        <button className={styles.btnOutline} onClick={toggleFocusHighlight} aria-pressed={focusHighlight}>
          {focusHighlight ? 'Disattiva' : 'Attiva'} evidenzia focus
        </button>
        <button className={styles.btnOutline} onClick={openCommand}>
          Comandi (⌘K)
        </button>
      </div>

      {commandOpen && <CommandPalette />}
    </aside>
  );
}
