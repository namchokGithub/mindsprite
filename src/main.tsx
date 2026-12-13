import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import '@/styles/index.css';
import { ThemeProvider } from '@/app/providers/theme-provider';
import { AppRouter } from '@/app/router/app-router';
import { Toaster } from '@/shared/components/ui/sonner';

import { startOfflineSupport } from '@/features/offline/offline-store';
startOfflineSupport();

const root = document.getElementById('root');
if (!root) throw new Error('Application root element is missing.');

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <AppRouter />
      <Toaster />
    </ThemeProvider>
  </StrictMode>,
);
