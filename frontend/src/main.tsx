import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

const container = document.getElementById('root');
if (!container) throw new Error('Elemento #root non trovato');

const root = createRoot(container);
root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
