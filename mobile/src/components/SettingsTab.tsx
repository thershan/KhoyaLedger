import React, { useEffect, useState } from 'react';
import { Globe, KeyRound, Link2, LogOut, Server, Shield, Trash2, UserPlus } from 'lucide-react';
import { api } from '../api';
import { AuthUser, Lang, StaffUser } from '../types';

interface Props {
  lang: Lang;
  user: AuthUser;
  isOnline: boolean;
  onToggleLang: () => void;
  onServerSaved: () => void;
  onLogout: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsTab: React.FC<Props> = ({
  lang,
  user,
  isOnline,
  onToggleLang,
  onServerSaved,
  onLogout,
  notify,
}) => {
  const isOwner = user.role === 'Owner';
  const [urlInput, setUrlInput] = useState(api.serverUrl);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [newUserName, setNewUserName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<'Collector' | 'Owner'>('Collector');

  // Change own password
  const [curPwd, setCurPwd] = useState('');
  const [nxtPwd, setNxtPwd] = useState('');

  // Reset staff password modal
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  const loadStaff = () => {
    if (!isOwner) return;
    api.getUsers().then(setStaff).catch(() => {});
  };

  useEffect(() => {
    loadStaff();
  }, [isOwner]);

  const handleSave = () => {
    api.setServerUrl(urlInput);
    onServerSaved();
  };

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.changePassword(curPwd, nxtPwd);
      notify('Your password has been updated!');
      setCurPwd('');
      setNxtPwd('');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleResetStaffPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await api.resetUserPassword(resetTarget.id, resetPwd);
      notify(`Password updated for ${resetTarget.userName}!`);
      setResetTarget(null);
      setResetPwd('');
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({
        userName: newUserName,
        password: newPassword,
        displayName: newDisplayName || newUserName,
        role: newRole,
      });
      notify(`Account '${newUserName}' (${newRole}) created!`);
      setNewUserName('');
      setNewPassword('');
      setNewDisplayName('');
      loadStaff();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteStaff = async (s: StaffUser) => {
    if (!window.confirm(`Deactivate login '${s.userName}'?`)) return;
    try {
      await api.deleteUser(s.id);
      notify(`Account '${s.userName}' deactivated.`);
      loadStaff();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="list-stack">
      {/* Profile & Logout */}
      <div className="card row-between">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <strong style={{ fontSize: 15 }}>{user.displayName}</strong>
            <span className={`badge ${isOwner ? 'violet' : 'blue'}`}>
              <Shield size={11} /> {user.role}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>@{user.userName}</div>
        </div>
        <button
          type="button"
          className="btn-sm"
          style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}
          onClick={onLogout}
        >
          <LogOut size={14} /> Logout
        </button>
      </div>

      {/* Change My Password */}
      <form className="card" onSubmit={handleChangeMyPassword}>
        <div className="card-title">
          <span>
            <KeyRound size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {lang === 'mr' ? 'माझा पासवर्ड बदला' : 'Change My Password'}
          </span>
        </div>
        <div className="grid-2 form-group">
          <div>
            <label className="form-label">Current Password</label>
            <input
              required
              type="password"
              className="input-box"
              placeholder="••••••"
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">New Password</label>
            <input
              required
              type="password"
              minLength={6}
              className="input-box"
              placeholder="Min 6 chars"
              value={nxtPwd}
              onChange={(e) => setNxtPwd(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" className="btn-primary btn-blue">
          Update Password
        </button>
      </form>

      {/* Staff Accounts Manager (Owner Only) */}
      {isOwner && (
        <div className="card">
          <div className="card-title">
            <span>
              <UserPlus size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Create & Manage Logins
            </span>
          </div>

          <form onSubmit={handleCreateStaff} style={{ marginBottom: 14 }}>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Username</label>
                <input
                  required
                  className="input-box"
                  placeholder="raju@khoya"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  className="input-box"
                  placeholder="Min 6 chars"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Display Name</label>
                <input
                  className="input-box"
                  placeholder="Raju (Morning)"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Access Level</label>
                <select
                  className="input-box"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                >
                  <option value="Collector">Collector (Intake Only)</option>
                  <option value="Owner">Owner (Full + P&L)</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn-primary">
              Create Staff Login
            </button>
          </form>

          <div className="list-stack">
            {staff.map((s) => (
              <div
                key={s.id}
                className="row-between"
                style={{ paddingTop: 8, borderTop: '1px dashed var(--border)' }}
              >
                <div>
                  <strong style={{ fontSize: 13 }}>{s.displayName}</strong>{' '}
                  <span className={`badge ${s.role === 'Owner' ? 'violet' : 'blue'}`}>{s.role}</span>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {s.userName} · {s.isActive ? 'Active' : 'Disabled'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-sm amber"
                    onClick={() => {
                      setResetTarget(s);
                      setResetPwd('');
                    }}
                  >
                    <KeyRound size={13} />
                  </button>
                  {s.id !== user.id && s.isActive && (
                    <button
                      type="button"
                      className="btn-sm"
                      style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}
                      onClick={() => handleDeleteStaff(s)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Server URL */}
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
            onClick={() => setUrlInput('https://khoyaledger-2.onrender.com')}
          >
            Cloud Server (Render)
          </button>
          <button type="button" className="chip-btn" onClick={() => setUrlInput('http://localhost:5000')}>
            localhost:5000
          </button>
        </div>

        <button type="button" className="btn-primary btn-blue" onClick={handleSave}>
          <Link2 size={16} /> Save & Test Connection
        </button>
      </div>

      {/* Language */}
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

      {/* Reset Staff Password Modal */}
      {resetTarget && (
        <div className="modal-backdrop" onClick={() => setResetTarget(null)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleResetStaffPassword}>
            <h3 style={{ marginBottom: 4 }}>Reset Password</h3>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              Account: <strong>{resetTarget.userName}</strong> ({resetTarget.role})
            </p>
            <div className="form-group">
              <label className="form-label">New Password (min 6 chars)</label>
              <input
                required
                type="password"
                minLength={6}
                className="input-box"
                value={resetPwd}
                onChange={(e) => setResetPwd(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary">
              Save New Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
