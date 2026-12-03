import { useApp } from '../context/AppContext';
import styles from './Toasts.module.css';

export const kindLabel: Record<string, string> = {
  info: 'Informazione',
  success: 'Completato',
  warning: 'Attenzione',
  error: 'Errore'
};

export function Toasts() {
  const { toasts, removeToast } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className={styles.container} role="region" aria-label="Notifiche" aria-live="polite">
      {toasts.map(t => (
        <div
          key={t.id}
          className={styles.item + ' ' + styles[t.kind]}
          onClick={() => removeToast(t.id)}
        >
          <div className={styles.kind}>{kindLabel[t.kind]}</div>
          <div className={styles.title}>{t.title}</div>
          {t.detail && <div className={styles.detail}>{t.detail}</div>}
          <button className={styles.close} aria-label="Chiudi notifica">&times;</button>
        </div>
      ))}
    </div>
  );
}
