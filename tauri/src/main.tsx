import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DeviceProvider } from './hooks/useDevices';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <DeviceProvider enabled={true}>
        <App />
      </DeviceProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
