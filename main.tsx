import React, { Component, ReactNode } from 'react';
import { installBrowserPolyfills } from './utils/polyfills';

try {
  installBrowserPolyfills();
} catch {
  // Never block boot if an exotic browser blocks a prototype patch
}

import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('MyAllTools render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EFF3F8] dark:bg-[#0B1120] p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-900 dark:border-slate-500 p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              MyAllTools
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              A temporary loading error occurred. Please reload the page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Recover cleanly once if a stale cached HTML references an old chunk after Cloudflare Pages deployment
const RELOAD_GUARD_KEY = 'myalltools_chunk_reload';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    if (!sessionStorage.getItem(RELOAD_GUARD_KEY)) {
      sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

let rootEl = document.getElementById('root');
if (!rootEl && document.body) {
  rootEl = document.createElement('div');
  rootEl.id = 'root';
  document.body.appendChild(rootEl);
}

if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
  try {
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // ignore storage errors
  }
}

// Unregister any stale caching service workers from previous deployments to prevent blank-screen chunk mismatches
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if (typeof caches !== 'undefined') {
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
  });
}
