import React from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import { DashboardStats, Lang } from '../types';

interface Props {
  lang: Lang;
  stats: DashboardStats | null;
  onRefresh: () => void;
}

export const DashboardTab: React.FC<Props> = ({ lang, stats, onRefresh }) => {
  const profit = stats?.estimatedNetProfit ?? 0;

  return (
    <div className="list-stack">
      <div className="row-between">
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>
            {lang === 'mr' ? 'दैनिक व्यवसाय डॅशबोर्ड' : 'Owner Business & P&L'}
          </h2>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{stats?.date || 'Today'}</div>
        </div>
        <button type="button" className="btn-sm blue" onClick={onRefresh}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* Profit & Loss Hero Card (Owner Only) */}
      <div
        className="payout-hero"
        style={{
          background:
            profit >= 0
              ? 'linear-gradient(135deg, #065f46 0%, #047857 100%)'
              : 'linear-gradient(135deg, #991b1b 0%, #b91c1c 100%)',
        }}
      >
        <div className="row-between" style={{ marginBottom: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', opacity: 0.9 }}>
            <TrendingUp size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {lang === 'mr' ? 'नफा व तोटा (Profit & Loss)' : 'Profit & Loss Overview'}
          </span>
          <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>
            Owner Only
          </span>
        </div>

        <div style={{ fontSize: 30, fontWeight: 900, color: '#fde047', marginBottom: 10 }}>
          {profit >= 0 ? '+' : '−'}₹{Math.abs(profit).toFixed(0)}
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', marginLeft: 8, opacity: 0.85 }}>
            Est. Net {profit >= 0 ? 'Profit' : 'Loss'}
          </span>
        </div>

        <div className="mini-grid" style={{ borderTopColor: 'rgba(255,255,255,0.25)', gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div>
            <span className="lbl" style={{ color: '#d1fae5' }}>Sales Revenue</span>
            <span className="val">₹{(stats?.totalSalesRevenue ?? 0).toFixed(0)}</span>
          </div>
          <div>
            <span className="lbl" style={{ color: '#d1fae5' }}>Milk Spend</span>
            <span className="val">₹{(stats?.totalMilkSpend ?? 0).toFixed(0)}</span>
          </div>
          <div>
            <span className="lbl" style={{ color: '#d1fae5' }}>Batch Cost</span>
            <span className="val">₹{(stats?.totalProductionCost ?? 0).toFixed(0)}</span>
          </div>
        </div>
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
