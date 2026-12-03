import { useApp } from '../context/AppContext';
import { MessageBubble } from './MessageBubble';
import { Composer } from './Composer';
import styles from './MainChat.module.css';
import { useEffect, useRef } from 'react';

export function MainChat() {
  const { activeTaskId, messages, contextPct } = useApp();
  const messagesRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef<number>(0);

  const msgs = activeTaskId ? messages[activeTaskId] || [] : [];

  useEffect(() => {
    const node = messagesRef.current;
    if (!node) return;
    if (msgs.length !== lastCountRef.current) {
      lastCountRef.current = msgs.length;
      node.scrollTop = node.scrollHeight;
    }
  }, [msgs.length, activeTaskId]);

  return (
    <div className={styles.root} id="main-content" role="main" aria-label="Area messaggi">
      <div className={styles.header}>
        <span className={styles.title}>
          {activeTaskId ? 'Task: ' + activeTaskId : 'Nessuna conversazione attiva'}
        </span>
        {contextPct > 0 && (
          <div className={styles.ctx}>
            <div className={styles.ctxBar}>
              <div className={styles.ctxFill} style={{ width: contextPct + '%' }} />
            </div>
            <span className={styles.ctxText}>{contextPct}% contesto sessione</span>
          </div>
        )}
      </div>
      <div className={styles.messages} ref={messagesRef} aria-live="polite">
        {msgs.length === 0 && !activeTaskId ? (
          <div className={styles.empty}>Seleziona una conversazione dalla sidebar o invia un nuovo task.</div>
        ) : (
          msgs.map((m, i) => (
            <MessageBubble key={m.id || i} message={m} focused={m.status === 'running'} />
          ))
        )}
      </div>
      <Composer />
    </div>
  );
}
