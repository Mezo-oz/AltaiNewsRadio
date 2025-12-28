/**
 * Editor Entry Point
 * 
 * LOCAL-ONLY: This editor must never be deployed publicly.
 * The guard below enforces this at runtime.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { EditorApp } from './EditorApp';
import './styles/editor.css';

// ═══════════════════════════════════════════════════════════════
// 🔒 LOCAL-ONLY GUARD (MUST BE FIRST)
// ═══════════════════════════════════════════════════════════════
if (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
  document.body.innerHTML = `
    <div style="color:#f87171;text-align:center;margin-top:100px;font-family:monospace;">
      <h2>Editor is local-only</h2>
      <p>Run via: npm run dev</p>
    </div>
  `;
  throw new Error('Editor is local-only. Run from localhost.');
}

// ═══════════════════════════════════════════════════════════════
// MOUNT REACT
// ═══════════════════════════════════════════════════════════════
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <EditorApp />
  </React.StrictMode>
);
