import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Milk, Server, ShieldCheck, User } from 'lucide-react';
import { api } from '../api';
import { AuthUser, Lang } from '../types';

interface Props {
  lang: Lang;
  onToggleLang: () => void;
  onLoggedIn: (user: AuthUser) => void;
}

export const LoginScreen: React.FC<Props> = ({ lang, onToggleLang, onLoggedIn }) => {
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [serverUrl, setServerUrl] = useState(api.serverUrl);
  const [showServer, setShowServer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      api.setServerUrl(serverUrl);
      const res = await api.login(userName, password);
      onLoggedIn(res.user);
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell" style={{ justifyContent: 'center', padding: 20 }}>
      <div style={{ position: 'absolute', top: 16, right: 16 }}>
        <button
          type="button"
          className="lang-chip"
          style={{ background: '#0f172a' }}
          onClick={onToggleLang}
        >
          {lang === 'mr' ? 'EN' : 'मराठी'}
        </button>
      </div>

      <div style={{ textAlign: 'center', marginBottom: 22 }}>
        <div
          className="brand-icon"
          style={{ width: 64, height: 64, borderRadius: 20, margin: '0 auto 12px auto' }}
        >
          <Milk size={34} />
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 900, color: 'var(--ink)' }}>
          {lang === 'mr' ? 'खोया लेजर' : 'KhoyaLedger'}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--muted)' }}>
          {lang === 'mr'
            ? 'मालक व दूध संकलक सुरक्षित लॉगिन'
            : 'Owner & Milk Collector Secure Login'}
        </p>
      </div>

      <form className="card" onSubmit={handleLogin} style={{ padding: 20 }}>
        {error && (
          <div
            style={{
              background: 'var(--rose-soft)',
              color: 'var(--rose)',
              padding: '9px 12px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 700,
              marginBottom: 12,
            }}
          >
            {error}
          </div>
        )}

        <div className="form-group">
          <label className="form-label">
            <User size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {lang === 'mr' ? 'युझरनेम / ईमेल' : 'Username / Email'}
          </label>
          <input
            type="text"
            required
            className="input-box"
            placeholder="owner@khoya or collector@khoya"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">
            <Lock size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {lang === 'mr' ? 'पासवर्ड' : 'Password'}
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              className="input-box"
              style={{ paddingRight: 40 }}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPwd((p) => !p)}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                border: 'none',
                background: 'transparent',
                color: 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <button type="submit" className="btn-primary btn-blue" disabled={loading} style={{ marginTop: 6 }}>
          <ShieldCheck size={18} />
          {loading
            ? lang === 'mr'
              ? 'तपासत आहे...'
              : 'Signing in...'
            : lang === 'mr'
            ? 'लॉगिन करा'
            : 'Sign In'}
        </button>

        {/* Quick Role Reference */}
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px dashed var(--border)',
            fontSize: 11.5,
            color: 'var(--muted)',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--ink-2)' }}>
            Quick Fill (Default Accounts):
          </div>
          <div className="grid-2">
            <button
              type="button"
              className="chip-btn"
              style={{ textAlign: 'center', padding: '7px 8px' }}
              onClick={() => {
                setUserName('owner@khoya');
                setPassword('Owner@123');
              }}
            >
              👑 Owner (Full Access)
            </button>
            <button
              type="button"
              className="chip-btn"
              style={{ textAlign: 'center', padding: '7px 8px' }}
              onClick={() => {
                setUserName('collector@khoya');
                setPassword('Collector@123');
              }}
            >
              🥛 Collector (Intake Only)
            </button>
          </div>
        </div>

        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <button
            type="button"
            style={{
              border: 'none',
              background: 'transparent',
              fontSize: 12,
              color: 'var(--primary)',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            onClick={() => setShowServer((s) => !s)}
          >
            <Server size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {showServer ? 'Hide Server URL' : 'Change Server URL'}
          </button>
        </div>

        {showServer && (
          <div style={{ marginTop: 8 }}>
            <input
              type="text"
              className="input-box"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://192.168.1.5:5000"
            />
          </div>
        )}
      </form>
    </div>
  );
};
