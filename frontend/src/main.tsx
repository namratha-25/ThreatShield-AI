import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { BACKEND_URL } from './api/client';

// Ensure all relative /api calls from the browser resolve directly to the backend
if (typeof window !== 'undefined' && BACKEND_URL) {
  const originalFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    if (typeof input === 'string' && input.startsWith('/api')) {
      input = `${BACKEND_URL}${input}`;
    } else if (input instanceof URL && input.pathname.startsWith('/api') && input.origin === window.location.origin) {
      input = new URL(`${BACKEND_URL}${input.pathname}${input.search}${input.hash}`);
    }
    return originalFetch.call(this, input, init);
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
