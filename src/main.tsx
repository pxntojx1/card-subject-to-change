import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';
import { applyTheme } from './ui/theme';
import { startTranslator } from './ui/i18n';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { watchErrors } from './ui/report';

applyTheme();
startTranslator();
watchErrors();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary escape={{ label: 'Reload the game', run: () => location.reload() }}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
