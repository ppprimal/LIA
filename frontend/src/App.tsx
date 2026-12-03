import { AppProvider, useApp } from './context/AppContext';
import { AppLayout } from './components/AppLayout';
import './index.css';

function AppInner() {
  const { loading } = useApp();
  if (loading) return null;
  return <AppLayout />;
}

export function App() {
  return (
    <AppProvider>
      <AppInner />
    </AppProvider>
  );
}
