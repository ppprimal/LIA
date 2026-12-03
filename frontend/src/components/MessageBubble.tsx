import styles from './MessageBubble.module.css';

type Props = {
  message: any;
  focused?: boolean;
};

export function MessageBubble({ message, focused }: Props) {
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';
  const status = message.status || '';
  const har = message.harness ? (' ' + message.harness) : '';
  const cls = styles.bubble + ' ' + (isUser ? styles.user : isSystem ? styles.system : styles.assistant) +
    (status ? ' ' + styles[status] : '') + (focused ? ' ' + styles.focused : '');

  const metaParts: string[] = [];
  if (har) metaParts.push('harness: ' + har.trim());
  if (status) metaParts.push('stato: ' + status);

  return (
    <div className={styles.row}>
      <div className={cls}>
        <div className={styles.body}>{message.content || ''}</div>
        {metaParts.length && (
          <div className={styles.meta}>{metaParts.join('  ·  ')}</div>
        )}
      </div>
    </div>
  );
}
