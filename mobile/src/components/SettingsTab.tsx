import React, { useState } from 'react';
import { Globe, Link2, Server } from 'lucide-react';
import { api } from '../api';
import { Lang } from '../types';

interface Props {
  lang: Lang;
  isOnline: boolean;
  onToggleLang: () => void;
  onServerSaved: () => void;
}

export const SettingsTab: React.FC<Props> = ({ lang, isOnline, onToggleLang, onServerSaved }) => {
  const [urlInput, setUrlInput] = useState(api.serverUrl);

  const handleSave = () => {
    api.setServerUrl(urlInput);
    onServerSaved();
  };

  return (
    <div className="list-stack">
      <div className="card">
        <div className="card-title">
          <span>
            <Server size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Central Server URL
          </span>
          <span className={`badge ${isOnline ? 'green' : 'rose'}`}>{isOnline ? 'Connected' : 'Offline'}</span>
        </div>

        <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
          {lang === 'mr'
            ? 'दुकान लॅपटॉपचा Wi-Fi IP टाका (उदा. http://192.168.1.5:5000) किंवा Render Cloud URL.'
            : 'Enter your shop laptop Wi-Fi IP (e.g. http://192.168.1.5:5000) or Render Cloud URL.'}
        </p>

        <input
          type="text"
          className="input-box"
          style={{ marginBottom: 10 }}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="http://192.168.1.5:5000"
        />

        <div className="chip-row" style={{ marginBottom: 10, marginTop: 0 }}>
          <button
            type="button"
            className="chip-btn"
            onClick={() => setUrlInput('http://localhost:5000')}
          >
            localhost:5000
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => setUrlInput('http://192.168.1.5:5000')}
          >
            Shop Wi-Fi IP
          </button>
        </div>

        <button type="button" className="btn-primary btn-blue" onClick={handleSave}>
          <Link2 size={16} /> Save & Test Connection
        </button>
      </div>

      <div className="card row-between">
        <div>
          <strong style={{ fontSize: 14 }}>
            <Globe size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            App Language
          </strong>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {lang === 'mr' ? 'मराठी (Marathi)' : 'English'}
          </div>
        </div>
        <button type="button" className="btn-sm blue" onClick={onToggleLang}>
          Switch to {lang === 'mr' ? 'English' : 'मराठी'}
        </button>
      </div>

      <div className="card">
        <strong style={{ fontSize: 14 }}>KhoyaLedger React Edition v2.0</strong>
        <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
          Built with React 19, TypeScript, Vite & Capacitor Android + ASP.NET Core 10 SQLite Ledger.
        </p>
      </div>
    </div>
  );
};
