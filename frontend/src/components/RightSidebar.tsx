import { useApp } from '../context/AppContext';
import styles from './RightSidebar.module.css';

export function RightSidebar() {
  const {
    harnesses,
    activeTaskId,
    messages,
    contextPct,
    tasks,
    runningTaskId
  } = useApp();

  const activeMsgs = activeTaskId ? messages[activeTaskId] || [] : [];
  const lastHarness = activeMsgs
    .slice()
    .reverse()
    .find(m => m.harness)?.harness;
  const skillsUsed: string[] = [];
  // raccogli skill usate dagli eventi di sistema (se presenti)
  for (const m of activeMsgs) {
    if (m.content.startsWith('Sintesi:')) continue;
    // le skill non sono in message; le ricaviamo dal task record se disponibile
  }
  const taskRec = tasks.find(t => t.id === activeTaskId);

  const status = runningTaskId ? 'running' : (taskRec?.status || 'idle');

  return (
    <aside className={styles.root} role="region" aria-label="Pipeline ambienti e contesto">
      <div className={styles.section}>
        <h2 className={styles.title}>Pipeline ambienti</h2>
        <div className={styles.step}>
          <span className={styles.stepNum}>1</span>
          <div>
            <div className={styles.stepLabel}>Ambiente (harness)</div>
            <select
              className={styles.select}
              value={lastHarness || ''}
              onChange={() => {}}
              disabled
              aria-label="Harness selezionato"
            >
              <option value="">{lastHarness || '—'}</option>
              {harnesses.map(h => (
                <option key={h.id} value={h.id}>{h.name} — {h.description}</option>
              ))}
            </select>
          </div>
        </div>
        <div className={styles.step}>
          <span className={styles.stepNum}>2</span>
          <div>
            <div className={styles.stepLabel}>Skill usate</div>
            <div className={styles.skillPills}>
              {skillsUsed.length ? skillsUsed.map(s => <span key={s} className={styles.pill}>{s}</span>) : (
                <span className={styles.pillEmpty}>— nessuna registrata</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.title}>Contesto sessione</h2>
        <div className={styles.ctxBox}>
          <div className={styles.ctxRow}>
            <span className={styles.ctxLabel}>Utilizzo contesto</span>
            <span className={styles.ctxValue}>{Math.round(contextPct)}%</span>
          </div>
          <div className={styles.barTrack}>
            <div className={styles.barFill} style={{ width: contextPct + '%' }} />
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.title}>Stato task</h2>
        <div className={styles.statusRow}>
          <div className={styles.statusChip}>
            <span className={styles.dot} style={{ background: statusColor(status) }} />
            <span>{status === 'running' ? 'In corso' : status === 'queued' ? 'In coda' : status === 'completed' ? 'Completata' : status === 'failed' ? 'Fallita' : 'Inattivo'}</span>
          </div>
          <span className={styles.hint}>{activeTaskId ? activeTaskId : '—'}</span>
        </div>
        <div className={styles.hintBlock}>
          Stati: in corso · in coda · completate · fallite
        </div>
      </div>
    </aside>
  );
}

function statusColor(status: string) {
  switch (status) {
    case 'completed': return 'var(--lia-completed)';
    case 'failed': return 'var(--lia-failed)';
    case 'running': return 'var(--lia-running)';
    case 'queued': return 'var(--lia-queued)';
    default: return 'var(--lia-text-sub)';
  }
}
