import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdminScreen, InternalTabletGate } from './App.jsx';
import './styles.css';

function AdminApp() {
  return <InternalTabletGate><div className="app-viewport"><AdminScreen onBack={() => window.location.assign('/')} /></div></InternalTabletGate>;
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>,
);
