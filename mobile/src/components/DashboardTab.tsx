import React from 'react';
import { RefreshCw } from 'lucide-react';
import { DashboardStats, Lang } from '../types';

interface Props {
  lang: Lang;
  stats: DashboardStats | null;
  onRefresh: () => void;
}

export const DashboardTab: React.FC<Props> = ({ lang, stats, onRefresh }) => {
  return (
    <div className="list-stack">
      <div className="row-between">
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>
            {lang === 'mr' ? 'दैनिक व्यवसाय डॅशबोर्ड' : 'Business Overview'}
          </h2>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{stats?.date || 'Today'}</div>
        </div>
        <button type="button" className="btn-sm blue" onClick={onRefresh}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-box blue">
          <div className="kpi-label">{lang === 'mr' ? 'आजचे एकूण दूध' : "Today's Milk"}</div>
          <div className="kpi-num">{(stats?.totalLitres ?? 0).toFixed(1)} L</div>
          <div className="kpi-sub">
            ☀️ {(stats?.morningLitres ?? 0).toFixed(1)}L · 🌙 {(stats?.eveningLitres ?? 0).toFixed(1)}L
          </div>
        </div>

        <div className="kpi-box amber">
          <div className="kpi-label">{lang === 'mr' ? 'खवा साठा' : 'Khoya Stock'}</div>
          <div className="kpi-num">{(stats?.khoyaStock ?? 0).toFixed(2)} kg</div>
          <div className="kpi-sub">Perpetual Ledger Balance</div>
        </div>

        <div className="kpi-box green">
          <div className="kpi-label">{lang === 'mr' ? 'आजचे दूध बिल' : "Today's Milk Bill"}</div>
          <div className="kpi-num">₹{(stats?.totalGross ?? 0).toFixed(0)}</div>
          <div className="kpi-sub">Pending Slips: {stats?.pendingCollections ?? 0}</div>
        </div>

        <div className="kpi-box violet">
          <div className="kpi-label">{lang === 'mr' ? 'सक्रिय शेतकरी' : 'Active Farmers'}</div>
          <div className="kpi-num">{stats?.activeFarmers ?? 0}</div>
          <div className="kpi-sub">Adv Due: ₹{(stats?.totalAdvanceOutstanding ?? 0).toFixed(0)}</div>
        </div>

        <div className="kpi-box">
          <div className="kpi-label">{lang === 'mr' ? 'शेतकरी देणे' : 'Milk Payable'}</div>
          <div className="kpi-num" style={{ color: 'var(--emerald)' }}>
            ₹{(stats?.totalMilkPayable ?? 0).toFixed(0)}
          </div>
          <div className="kpi-sub">Unsettled farmer balance</div>
        </div>

        <div className="kpi-box">
          <div className="kpi-label">{lang === 'mr' ? 'ग्राहक येणे बाकी' : 'Sales Receivable'}</div>
          <div className="kpi-num" style={{ color: 'var(--rose)' }}>
            ₹{(stats?.totalReceivables ?? 0).toFixed(0)}
          </div>
          <div className="kpi-sub">Pending customer dues</div>
        </div>
      </div>

      {stats?.recentBatches && stats.recentBatches.length > 0 && (
        <div className="card">
          <div className="card-title">Recent Kadhai Batches</div>
          <div className="list-stack">
            {stats.recentBatches.map((b) => (
              <div
                key={b.id}
                className="row-between"
                style={{ paddingBottom: 6, borderBottom: '1px dashed var(--border)' }}
              >
                <div>
                  <strong>{b.batchNumber}</strong>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {b.milkUsedLitres}L → {b.khoyaProducedKg}kg
                  </div>
                </div>
                <span className={`badge ${b.yieldPercent >= 20 ? 'green' : 'amber'}`}>
                  {b.yieldPercent}% yield
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
