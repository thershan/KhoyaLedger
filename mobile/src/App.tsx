import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Factory,
  Milk,
  Settings,
} from 'lucide-react';
import { api } from './api';
import { DashboardTab } from './components/DashboardTab';
import { IntakeTab } from './components/IntakeTab';
import { LedgersTab } from './components/LedgersTab';
import { ProductionSalesTab } from './components/ProductionSalesTab';
import { SettingsTab } from './components/SettingsTab';
import { t } from './i18n';
import { CollectionSlip, DashboardStats, Farmer, Lang, MainTab } from './types';

export function App() {
  const [tab, setTab] = useState<MainTab>('intake');
  const [lang, setLang] = useState<Lang>('mr');
  const [isOnline, setIsOnline] = useState(false);

  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [slips, setSlips] = useState<CollectionSlip[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const tr = t(lang);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshAll = useCallback(async () => {
    const ok = await api.ping();
    setIsOnline(ok);
    if (!ok) return;
    try {
      const [fList, cList, dStats] = await Promise.all([
        api.getFarmers(),
        api.getTodayCollections(),
        api.getDashboard(),
      ]);
      setFarmers(fList);
      setSlips(cList);
      setStats(dStats);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-icon">
            <Milk size={22} />
          </div>
          <div>
            <div className="brand-title">{tr.brand}</div>
            <div className="brand-sub">{tr.subtitle}</div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`status-chip ${isOnline ? 'online' : ''}`}
            onClick={refreshAll}
          >
            <span className="status-dot" />
            {isOnline ? tr.online : tr.offline}
          </button>
          <button
            type="button"
            className="lang-chip"
            onClick={() => setLang((prev) => (prev === 'mr' ? 'en' : 'mr'))}
          >
            {lang === 'mr' ? 'EN' : 'मराठी'}
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && <div className={`toast ${toast.type}`}>{toast.msg}</div>}

      {/* Main Content */}
      <main className="main-content">
        {tab === 'intake' && (
          <IntakeTab lang={lang} farmers={farmers} onSaved={refreshAll} notify={notify} />
        )}
        {tab === 'ledgers' && (
          <LedgersTab
            lang={lang}
            farmers={farmers}
            slips={slips}
            onRefresh={refreshAll}
            notify={notify}
          />
        )}
        {tab === 'production' && (
          <ProductionSalesTab lang={lang} notify={notify} onUpdated={refreshAll} />
        )}
        {tab === 'dashboard' && (
          <DashboardTab lang={lang} stats={stats} onRefresh={refreshAll} />
        )}
        {tab === 'settings' && (
          <SettingsTab
            lang={lang}
            isOnline={isOnline}
            onToggleLang={() => setLang((prev) => (prev === 'mr' ? 'en' : 'mr'))}
            onServerSaved={refreshAll}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="bottom-nav">
        <button
          type="button"
          className={`nav-btn ${tab === 'intake' ? 'active' : ''}`}
          onClick={() => setTab('intake')}
        >
          <Milk size={20} />
          <span>{tr.tabs.intake}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === 'ledgers' ? 'active' : ''}`}
          onClick={() => setTab('ledgers')}
        >
          <BookOpen size={20} />
          <span>{tr.tabs.ledgers}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === 'production' ? 'active' : ''}`}
          onClick={() => setTab('production')}
        >
          <Factory size={20} />
          <span>{tr.tabs.production}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setTab('dashboard')}
        >
          <BarChart3 size={20} />
          <span>{tr.tabs.dashboard}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          <Settings size={20} />
          <span>{tr.tabs.settings}</span>
        </button>
      </nav>
    </div>
  );
}

export default App;
