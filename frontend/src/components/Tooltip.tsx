import { useApp } from '../context/AppContext';
import styles from './Tooltips.module.css';

export function Tooltip({ children, text }: { children: React.ReactNode; text: string }) {
  const { focusHighlight } = useApp();
  if (!focusHighlight) return children;
  return (
    <span className={styles.wrapper} data-tooltip={text}>
      {children}
    </span>
  );
}
