import { LeftSidebar } from './LeftSidebar';
import { MainChat } from './MainChat';
import { RightSidebar } from './RightSidebar';
import { Toasts } from './Toasts';
import styles from './AppLayout.module.css';

export function AppLayout() {
  return (
    <div className={styles.root}>
      <LeftSidebar />
      <div className={styles.main}>
        <MainChat />
      </div>
      <RightSidebar />
      <Toasts />
    </div>
  );
}
