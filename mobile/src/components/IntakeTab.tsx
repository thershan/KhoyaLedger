import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MessageCircle, Moon, Search, Sun } from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import { CollectionSlip, Farmer, Lang } from '../types';

interface Props {
  lang: Lang;
  isOwner: boolean;
  farmers: Farmer[];
  onSaved: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const IntakeTab: React.FC<Props> = ({ lang, isOwner, farmers, onSaved, notify }) => {
  const tr = t(lang);
  const [shift, setShift] = useState<'Morning' | 'Evening'>(() =>
    new Date().getHours() < 14 ? 'Morning' : 'Evening'
  );
  const [search, setSearch] = useState('');
  const [selectedFarmer, setSelectedFarmer] = useState<Farmer | null>(null);
  const [litres, setLitres] = useState<number>(10);
  const [fat, setFat] = useState<number>(6.5);
  const [rate, setRate] = useState<number>(0);
  const [slabLabel, setSlabLabel] = useState<string>('');
  const [autoPost, setAutoPost] = useState<boolean>(isOwner);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<CollectionSlip | null>(null);

  const filteredFarmers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return farmers;
    return farmers.filter(
      (f) =>
        f.farmerCode.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        f.village.toLowerCase().includes(q)
    );
  }, [farmers, search]);

  useEffect(() => {
    if (farmers.length === 0) {
      setSelectedFarmer(null);
      return;
    }
    if (!selectedFarmer) {
      setSelectedFarmer(farmers[0]);
    } else {
      const updated = farmers.find((f) => f.id === selectedFarmer.id);
      setSelectedFarmer(updated || farmers[0]);
    }
  }, [farmers]);

  useEffect(() => {
    if (!selectedFarmer) return;
    let active = true;
    api
      .previewRate(selectedFarmer.milkType, fat)
      .then((res: any) => {
        if (!active) return;
        setRate(Number(res.rate ?? 0));
        if (res.rate === 0) {
          setSlabLabel('No rate slab found');
        } else if (res.isFlat) {
          setSlabLabel('Flat rate');
        } else if (res.minFat != null && res.maxFat != null) {
          setSlabLabel(`Fat ${res.minFat}–${res.maxFat}%`);
        } else {
          setSlabLabel('Fat-based slab');
        }
      })
      .catch(() => {
        if (active) {
          setRate(0);
          setSlabLabel('Offline / rate unavailable');
        }
      });
    return () => {
      active = false;
    };
  }, [selectedFarmer, fat]);

  const grossAmount = Math.round(litres * rate * 100) / 100;

  const adjustLitres = (delta: number) => {
    setLitres((prev) => Math.max(0.5, Math.round((prev + delta) * 10) / 10));
  };

  const adjustFat = (delta: number) => {
    setFat((prev) => Math.max(1.0, Math.min(12.0, Math.round((prev + delta) * 10) / 10)));
  };

  const handleSave = async () => {
    if (!selectedFarmer) {
      notify(lang === 'mr' ? 'कृपया शेतकरी निवडा' : 'Please select a farmer', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const slip = await api.saveCollection({
        farmerId: selectedFarmer.id,
        litres,
        fat,
        shift,
        autoPost: isOwner && autoPost,
      });
      setReceipt(slip);
      onSaved();
    } catch (err: any) {
      notify(err.message || 'Failed to save collection', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const shareOnWhatsApp = () => {
    if (!receipt) return;
    const text =
      `*KhoyaLedger Milk Receipt*\n` +
      `Slip: ${receipt.receiptNumber}\n` +
      `Farmer: #${receipt.farmerCode} ${receipt.farmerName}\n` +
      `Shift: ${receipt.shift}\n` +
      `Milk: ${receipt.litres} L | Fat: ${receipt.fat}%\n` +
      `Rate: ₹${receipt.appliedRate.toFixed(2)}/L\n` +
      `*Total: ₹${receipt.grossValue.toFixed(2)}*`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="list-stack">
      <div className="segment-row">
        <button
          type="button"
          className={`segment-btn ${shift === 'Morning' ? 'active' : ''}`}
          onClick={() => setShift('Morning')}
        >
          <Sun size={16} /> {tr.morning}
        </button>
        <button
          type="button"
          className={`segment-btn ${shift === 'Evening' ? 'active' : ''}`}
          onClick={() => setShift('Evening')}
        >
          <Moon size={16} /> {tr.evening}
        </button>
      </div>

      <section className="card">
        <div className="card-title">
          <span>{tr.selectFarmer}</span>
          {selectedFarmer && (
            <span className={`badge ${selectedFarmer.milkType === 'Buffalo' ? 'amber' : 'blue'}`}>
              {selectedFarmer.milkType === 'Buffalo' ? '🐃 Buffalo' : '🐄 Cow'}
            </span>
          )}
        </div>

        <div className="search-wrap">
          <Search size={16} />
          <input
            type="text"
            className="input-box search-input"
            placeholder={tr.searchFarmerPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="farmer-scroll">
          {filteredFarmers.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`farmer-pill ${selectedFarmer?.id === f.id ? 'selected' : ''}`}
              onClick={() => setSelectedFarmer(f)}
            >
              <div className="fp-code">#{f.farmerCode}</div>
              <div className="fp-name">{f.name}</div>
              <div className="fp-meta">
                {f.village || '—'}
                {isOwner ? ` · Adv ₹${f.advanceBalance.toFixed(0)}` : ''}
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <span>{tr.milkQty}</span>
          <span className="badge blue">LITRES</span>
        </div>
        <div className="stepper-row">
          <button type="button" className="step-btn" onClick={() => adjustLitres(-1)}>
            −
          </button>
          <div className="step-display">
            <input
              type="number"
              step="0.1"
              className="step-input"
              value={litres}
              onChange={(e) => setLitres(Math.max(0, parseFloat(e.target.value) || 0))}
            />
            <span className="step-unit">L</span>
          </div>
          <button type="button" className="step-btn" onClick={() => adjustLitres(1)}>
            +
          </button>
        </div>
        <div className="chip-row">
          {[0.5, 1, 2, 5, 10].map((v) => (
            <button key={v} type="button" className="chip-btn" onClick={() => adjustLitres(v)}>
              +{v} L
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <span>{tr.fatPct}</span>
          <span className="badge amber">FAT %</span>
        </div>
        <div className="stepper-row">
          <button type="button" className="step-btn" onClick={() => adjustFat(-0.1)}>
            −
          </button>
          <div className="step-display">
            <input
              type="number"
              step="0.1"
              className="step-input"
              value={fat}
              onChange={(e) => setFat(Math.max(0, parseFloat(e.target.value) || 0))}
            />
            <span className="step-unit">%</span>
          </div>
          <button type="button" className="step-btn" onClick={() => adjustFat(0.1)}>
            +
          </button>
        </div>
        <div className="chip-row">
          {[-0.2, -0.1, 0.1, 0.2, 0.5].map((v) => (
            <button key={v} type="button" className="chip-btn" onClick={() => adjustFat(v)}>
              {v > 0 ? `+${v}` : v}
            </button>
          ))}
        </div>
      </section>

      <section className="payout-hero">
        <div className="payout-grid">
          <div>
            <div className="payout-sublabel">{tr.appliedRate}</div>
            <div className="payout-subval">₹{rate.toFixed(2)} / L</div>
            {slabLabel && <div style={{ fontSize: 10.5, opacity: 0.85 }}>{slabLabel}</div>}
          </div>
          <div style={{ opacity: 0.6, fontSize: 18 }}>×</div>
          <div>
            <div className="payout-sublabel">{tr.totalLitres}</div>
            <div className="payout-subval">{litres.toFixed(1)} L</div>
          </div>
        </div>
        <div className="payout-total-wrap">
          <div className="payout-sublabel">{tr.grossPayout}</div>
          <div className="payout-total">₹{grossAmount.toFixed(2)}</div>
        </div>
      </section>

      {isOwner && (
        <label className="card row-between" style={{ cursor: 'pointer', padding: '10px 14px' }}>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{tr.autoPost}</span>
          <input
            type="checkbox"
            checked={autoPost}
            onChange={(e) => setAutoPost(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: '#059669' }}
          />
        </label>
      )}

      <button type="button" className="btn-primary" disabled={submitting} onClick={handleSave}>
        <CheckCircle2 size={18} />
        {submitting ? tr.saving : tr.saveSlip}
      </button>

      {receipt && (
        <div className="modal-backdrop" onClick={() => setReceipt(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <span className="badge green" style={{ fontSize: 12, padding: '5px 12px' }}>
                ✅ {tr.receiptSaved}
              </span>
              <h3 style={{ marginTop: 8, fontSize: 18, fontWeight: 900 }}>KhoyaLedger Dairy</h3>
              <p style={{ fontSize: 12, color: 'var(--muted)' }}>
                #{receipt.receiptNumber} · {receipt.shift} ({receipt.status})
              </p>
            </div>

            <div className="card" style={{ background: 'var(--surface-muted)', marginBottom: 12 }}>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Farmer</span>
                <strong>
                  #{receipt.farmerCode} {receipt.farmerName}
                </strong>
              </div>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Litres / Fat</span>
                <strong>
                  {receipt.litres} L @ {receipt.fat}%
                </strong>
              </div>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Rate</span>
                <strong>₹{receipt.appliedRate.toFixed(2)} / L</strong>
              </div>
              <div
                className="row-between"
                style={{ paddingTop: 8, borderTop: '1px dashed var(--border)', fontSize: 16 }}
              >
                <strong>Total</strong>
                <strong style={{ color: 'var(--emerald)' }}>₹{receipt.grossValue.toFixed(2)}</strong>
              </div>
            </div>

            <div className="list-stack">
              <button type="button" className="btn-primary" onClick={shareOnWhatsApp}>
                <MessageCircle size={17} /> {tr.shareWhatsapp}
              </button>
              <button
                type="button"
                className="btn-primary btn-blue"
                onClick={() => {
                  setReceipt(null);
                  setLitres(10);
                }}
              >
                {tr.nextFarmer}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
