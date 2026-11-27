// ── main.jsx — Application Entry Point ────────────────────────────────────
// This is the very first file that runs when the browser loads the app.
// It does three things:
//   1. Imports the global CSS (Tailwind + our design tokens)
//   2. Imports i18n (sets up English/Arabic translations)
//   3. Mounts the React app into the <div id="root"> in index.html

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './index.css';         // 1. Global styles + Tailwind
import './i18n/index.js';     // 2. Translation setup (must run before App renders)
import App from './App.jsx';  // 3. The main component with all routes

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* StrictMode is a development tool — it helps catch bugs early.
        It renders components twice in dev mode to detect side effects.
        It has NO effect in production. */}
    <App />
  </StrictMode>,
);
