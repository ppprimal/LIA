import { useApp } from '../context/AppContext';
import styles from './CommandPalette.module.css';

const COMMANDS = [
  { key: '⌘K', label: 'Apri palette comandi', desc: 'Azioni rapide e navigazione' },
  { key: 'Enter', label: 'Invia messaggio', desc: 'Nel compositore, invia il task' },
  { key: 'Shift+Enter', label: 'Nuova riga', desc: 'Nel compositore, senza inviare' },
  { key: 'Esc', label: 'Chiudi palette / modale', desc: 'Esci dalle sovrapposizioni' }
];

export function CommandPalette() {
  const { commandOpen, closeCommand } = useApp();
  if (!commandOpen) return null;
  return (
    <>
      <div className={styles.backdrop} onClick={closeCommand} />
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Comandi">
        <div className={styles.header}>
          <span className={styles.title}>Comandi (⌘K)</span>
          <button className={styles.close} onClick={closeCommand} aria-label="Chiudi">×</button>
        </div>
        <div className={styles.list}>
          {COMMANDS.map(c => (
            <div key={c.key} className={styles.row}>
              <kbd className={styles.kbd}>{c.key}</kbd>
              <div className={styles.text}>
                <span className={styles.label}>{c.label}</span>
                <span className={styles.desc}>{c.desc}</span>
              </div>
            </div>
          ))}
        </div>
        <div className={styles.hint}>
          Chiudi con Esc o clicca fuori dalla palette.
        </div>
      </div>
    </>
  );
}
