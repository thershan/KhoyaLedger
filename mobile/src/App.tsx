import { useCallback, useEffect, useState } from 'react';
import { BarChart3, BookOpen, Factory, Milk, Settings } from 'lucide-react';
import { api } from './api';
import { DashboardTab } from './components/DashboardTab';
import { IntakeTab } from './components/IntakeTab';
import { LedgersTab } from './components/LedgersTab';
import { LoginScreen } from './components/LoginScreen';
import { ProductionSalesTab } from './components/ProductionSalesTab';
import { SettingsTab } from './components/SettingsTab';
import { t } from './i18n';
import { AuthUser, CollectionSlip, DashboardStats, Farmer, Lang, MainTab } from './types';

export function App() {
  const [user, setUser] = useState<AuthUser | null>(() => api.getSavedUser());
  const [tab, setTab] = useState<MainTab>('intake');
  const [lang, setLang] = useState<Lang>('mr');
  const [isOnline, setIsOnline] = useState(false);

  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [slips, setSlips] = useState<CollectionSlip[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const tr = t(lang);
  const isOwner = user?.role === 'Owner';

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const handleLogout = useCallback(() => {
    api.clearAuth();
    setUser(null);
    setFarmers([]);
    setSlips([]);
    setStats(null);
    setTab('intake');
  }, []);

  useEffect(() => {
    api.onUnauthorized = handleLogout;
  }, [handleLogout]);

  const refreshAll = useCallback(async () => {
    const ok = await api.ping();
    setIsOnline(ok);
    if (!ok || !user) return;
    try {
      const [fList, cList] = await Promise.all([api.getFarmers(), api.getTodayCollections()]);
      setFarmers(fList);
      setSlips(cList);
      if (user.role === 'Owner') {
        const dStats = await api.getDashboard();
        setStats(dStats);
      } else {
        setStats(null);
      }
    } catch {
      // ignore transient errors
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshAll();
    }
  }, [user, refreshAll]);

  if (!user) {
    return (
      <LoginScreen
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'mr' ? 'en' : 'mr'))}
        onLoggedIn={(u) => {
          setUser(u);
          setTab('intake');
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-icon">
            <Milk size={22} />
          </div>
          <div>
            <div className="brand-title">{tr.brand}</div>
            <div className="brand-sub">
              {user.displayName} · {user.role}
            </div>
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

      {toast && <div className={`toast ${toast.type}`}>{toast.msg}</div>}

      <main className="main-content">
        {tab === 'intake' && (
          <IntakeTab
            lang={lang}
            isOwner={isOwner}
            farmers={farmers}
            onSaved={refreshAll}
            notify={notify}
          />
        )}
        {tab === 'ledgers' && (
          <LedgersTab
            lang={lang}
            isOwner={isOwner}
            farmers={farmers}
            slips={slips}
            onRefresh={refreshAll}
            notify={notify}
          />
        )}
        {isOwner && tab === 'production' && (
          <ProductionSalesTab lang={lang} notify={notify} onUpdated={refreshAll} />
        )}
        {isOwner && tab === 'dashboard' && (
          <DashboardTab lang={lang} stats={stats} onRefresh={refreshAll} />
        )}
        {tab === 'settings' && (
          <SettingsTab
            lang={lang}
            user={user}
            isOnline={isOnline}
            onToggleLang={() => setLang((prev) => (prev === 'mr' ? 'en' : 'mr'))}
            onServerSaved={refreshAll}
            onLogout={handleLogout}
            notify={notify}
          />
        )}
      </main>

      <nav
        className="bottom-nav"
        style={{ gridTemplateColumns: isOwner ? 'repeat(5, 1fr)' : 'repeat(3, 1fr)' }}
      >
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
          <span>{isOwner ? tr.tabs.ledgers : tr.todaySlips}</span>
        </button>

        {isOwner && (
          <button
            type="button"
            className={`nav-btn ${tab === 'production' ? 'active' : ''}`}
            onClick={() => setTab('production')}
          >
            <Factory size={20} />
            <span>{tr.tabs.production}</span>
          </button>
        )}

        {isOwner && (
          <button
            type="button"
            className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setTab('dashboard')}
          >
            <BarChart3 size={20} />
            <span>{tr.tabs.dashboard}</span>
          </button>
        )}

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
