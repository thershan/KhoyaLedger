import React, { useEffect, useState } from 'react';
import { Check, IndianRupee, Plus, Trash2, UserPlus } from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import { CollectionSlip, Farmer, Lang, RateSlab, SettlementItem, SettlementPreview } from '../types';

interface Props {
  lang: Lang;
  isOwner: boolean;
  farmers: Farmer[];
  slips: CollectionSlip[];
  onRefresh: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const LedgersTab: React.FC<Props> = ({ lang, isOwner, farmers, slips, onRefresh, notify }) => {
  const tr = t(lang);
  const [subTab, setSubTab] = useState<'slips' | 'farmers' | 'settlements' | 'rates'>('slips');
  const [shiftFilter, setShiftFilter] = useState('');
  const [rates, setRates] = useState<RateSlab[]>([]);
  const [newRate, setNewRate] = useState({ milkType: 'Buffalo', isFlat: false, minFat: '6.0', maxFat: '6.9', rate: '52' });

  // Add Farmer Modal
  const [showAddFarmer, setShowAddFarmer] = useState(false);
  const [farmerError, setFarmerError] = useState('');
  const [savingFarmer, setSavingFarmer] = useState(false);
  const [newFarmer, setNewFarmer] = useState({
    farmerCode: '',
    name: '',
    village: '',
    mobile: '',
    milkType: 'Buffalo',
  });

  // Advance Modal
  const [advanceFarmer, setAdvanceFarmer] = useState<Farmer | null>(null);
  const [advAmount, setAdvAmount] = useState('500');
  const [advType, setAdvType] = useState<'Disbursement' | 'DirectRepayment'>('Disbursement');
  const [advRecType, setAdvRecType] = useState<'None' | 'FixedPerLitre' | 'PercentOfGross'>('PercentOfGross');
  const [advRecValue, setAdvRecValue] = useState('25');
  const [advNotes, setAdvNotes] = useState('');

  // Settlements
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [settleFarmerId, setSettleFarmerId] = useState<number>(0);
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 10);
    return d.toISOString().split('T')[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [preview, setPreview] = useState<SettlementPreview | null>(null);

  useEffect(() => {
    if (farmers.length > 0 && settleFarmerId === 0) {
      setSettleFarmerId(farmers[0].id);
    }
  }, [farmers, settleFarmerId]);

  useEffect(() => {
    if (isOwner && subTab === 'settlements') {
      api.getSettlements().then(setSettlements).catch(() => {});
    }
    if (isOwner && subTab === 'rates') {
      api.getRates().then(setRates).catch(() => {});
    }
  }, [subTab, isOwner]);

  const filteredSlips = shiftFilter ? slips.filter((s) => s.shift === shiftFilter) : slips;

  const handlePostSlip = async (id: number) => {
    try {
      await api.postCollection(id);
      notify('Collection posted to farmer payable!');
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteSlip = async (slip: CollectionSlip) => {
    if (!window.confirm(`Delete slip ${slip.receiptNumber} (${slip.farmerName})?`)) return;
    try {
      await api.deleteCollection(slip.id);
      notify(`Slip ${slip.receiptNumber} deleted.`);
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateFarmer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFarmerError('');
    setSavingFarmer(true);
    try {
      await api.createFarmer(newFarmer);
      notify('Farmer added!');
      setShowAddFarmer(false);
      setNewFarmer({ farmerCode: '', name: '', village: '', mobile: '', milkType: 'Buffalo' });
      onRefresh();
    } catch (err: any) {
      const msg = err.message || 'Failed to add farmer';
      setFarmerError(msg);
      notify(msg, 'error');
    } finally {
      setSavingFarmer(false);
    }
  };

  const handleDeleteFarmer = async (f: Farmer) => {
    if (!window.confirm(`Remove farmer #${f.farmerCode} ${f.name}?`)) return;
    try {
      await api.deleteFarmer(f.id);
      notify(`Farmer #${f.farmerCode} removed.`);
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceFarmer) return;
    try {
      await api.createAdvance({
        farmerId: advanceFarmer.id,
        type: advType,
        amount: parseFloat(advAmount) || 0,
        recoveryType: advRecType,
        recoveryValue: advRecType === 'None' ? undefined : parseFloat(advRecValue) || 0,
        notes: advNotes,
      });
      notify('Advance updated!');
      setAdvanceFarmer(null);
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePreviewSettlement = async () => {
    if (!settleFarmerId) return;
    try {
      const p = await api.previewSettlement(settleFarmerId, fromDate, toDate);
      setPreview(p);
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePostSettlement = async () => {
    if (!settleFarmerId) return;
    try {
      await api.postSettlement(settleFarmerId, fromDate, toDate);
      notify('Settlement posted!');
      setPreview(null);
      api.getSettlements().then(setSettlements).catch(() => {});
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePaySettlement = async (s: SettlementItem) => {
    try {
      await api.paySettlement(s.id, s.outstandingPayable, 'Cash');
      notify(`Paid ₹${s.outstandingPayable.toFixed(2)} to ${s.farmerName}`);
      api.getSettlements().then(setSettlements).catch(() => {});
      onRefresh();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="list-stack">
      {isOwner && (
        <div className="segment-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <button
            type="button"
            className={`segment-btn ${subTab === 'slips' ? 'active' : ''}`}
            onClick={() => setSubTab('slips')}
          >
            {tr.todaySlips}
          </button>
          <button
            type="button"
            className={`segment-btn ${subTab === 'farmers' ? 'active' : ''}`}
            onClick={() => setSubTab('farmers')}
          >
            {tr.farmers}
          </button>
          <button
            type="button"
            className={`segment-btn ${subTab === 'settlements' ? 'active' : ''}`}
            onClick={() => setSubTab('settlements')}
          >
            {tr.settlements}
          </button>
          <button
            type="button"
            className={`segment-btn ${subTab === 'rates' ? 'active' : ''}`}
            onClick={() => setSubTab('rates')}
          >
            Rates
          </button>
        </div>
      )}

      {/* SLIPS */}
      {(!isOwner || subTab === 'slips') && (
        <>
          <div className="chip-row" style={{ marginTop: 0 }}>
            {['', 'Morning', 'Evening'].map((sh) => (
              <button
                key={sh || 'all'}
                type="button"
                className="chip-btn"
                style={shiftFilter === sh ? { background: '#0f172a', color: '#fff' } : {}}
                onClick={() => setShiftFilter(sh)}
              >
                {sh === '' ? 'All' : sh}
              </button>
            ))}
          </div>

          {filteredSlips.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
              No collection slips recorded today.
            </div>
          ) : (
            filteredSlips.map((s) => (
              <div key={s.id} className="card">
                <div className="row-between">
                  <div>
                    <span className="badge blue" style={{ marginRight: 6 }}>
                      #{s.farmerCode}
                    </span>
                    <strong>{s.farmerName}</strong>
                  </div>
                  <span className={`badge ${s.status === 'Posted' ? 'green' : 'amber'}`}>{s.status}</span>
                </div>
                <div className="mini-grid">
                  <div>
                    <span className="lbl">Litres</span>
                    <span className="val">{Number(s.litres ?? 0).toFixed(1)}</span>
                  </div>
                  <div>
                    <span className="lbl">Fat %</span>
                    <span className="val">{Number(s.fat ?? 0).toFixed(1)}</span>
                  </div>
                  <div>
                    <span className="lbl">Rate</span>
                    <span className="val">₹{Number(s.appliedRate ?? 0).toFixed(1)}</span>
                  </div>
                  <div>
                    <span className="lbl">Amount</span>
                    <span className="val" style={{ color: 'var(--emerald)' }}>
                      ₹{Number(s.grossValue ?? (s as any).grossMilkValue ?? 0).toFixed(0)}
                    </span>
                  </div>
                </div>
                {isOwner && (
                  <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    {s.status === 'Pending' && (
                      <button type="button" className="btn-sm green" onClick={() => handlePostSlip(s.id)}>
                        <Check size={14} /> Post
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-sm"
                      style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}
                      onClick={() => handleDeleteSlip(s)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </>
      )}

      {/* FARMERS (OWNER ONLY) */}
      {isOwner && subTab === 'farmers' && (
        <>
          <button
            type="button"
            className="btn-primary btn-blue"
            onClick={() => {
              setFarmerError('');
              setShowAddFarmer(true);
            }}
          >
            <UserPlus size={17} /> Add New Farmer
          </button>

          {farmers.map((f) => (
            <div key={f.id} className="card">
              <div className="row-between">
                <div>
                  <span className="badge blue" style={{ marginRight: 6 }}>
                    #{f.farmerCode}
                  </span>
                  <strong>{f.name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {f.village || 'No village'} · {f.mobile || 'No phone'}
                  </div>
                </div>
                <span className={`badge ${f.milkType === 'Buffalo' ? 'amber' : 'blue'}`}>{f.milkType}</span>
              </div>

              <div className="row-between" style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
                <div style={{ fontSize: 12 }}>
                  Adv: <strong style={{ color: 'var(--rose)' }}>₹{Number(f.advanceBalance ?? 0).toFixed(0)}</strong> · Pay:{' '}
                  <strong style={{ color: 'var(--emerald)' }}>₹{Number(f.milkPayable ?? 0).toFixed(0)}</strong>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn-sm amber" onClick={() => setAdvanceFarmer(f)}>
                    <IndianRupee size={13} /> Adv
                  </button>
                  <button
                    type="button"
                    className="btn-sm"
                    style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}
                    onClick={() => handleDeleteFarmer(f)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </>
      )}

      {/* SETTLEMENTS (OWNER ONLY) */}
      {isOwner && subTab === 'settlements' && (
        <>
          <div className="card">
            <div className="card-title">Generate Settlement (Double-Cap Recovery)</div>
            <div className="form-group">
              <label className="form-label">Farmer</label>
              <select
                className="input-box"
                value={settleFarmerId}
                onChange={(e) => setSettleFarmerId(Number(e.target.value))}
              >
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    #{f.farmerCode} - {f.name} (Adv ₹{f.advanceBalance.toFixed(0)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">From</label>
                <input
                  type="date"
                  className="input-box"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">To</label>
                <input
                  type="date"
                  className="input-box"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </div>
            <button type="button" className="btn-primary btn-blue" onClick={handlePreviewSettlement}>
              Preview Settlement
            </button>

            {preview && (
              <div className="card" style={{ marginTop: 10, background: 'var(--surface-muted)' }}>
                <div className="row-between">
                  <span>Unsettled Collections</span>
                  <strong>{preview.collectionsCount}</strong>
                </div>
                <div className="row-between">
                  <span>Gross Milk Value</span>
                  <strong>₹{preview.grossMilkValue.toFixed(2)}</strong>
                </div>
                <div className="row-between">
                  <span>Advance Recovered (Capped)</span>
                  <strong style={{ color: 'var(--rose)' }}>−₹{preview.advanceRecovered.toFixed(2)}</strong>
                </div>
                <div className="row-between" style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <strong>Net Payable</strong>
                  <strong style={{ color: 'var(--emerald)', fontSize: 17 }}>₹{preview.netPayable.toFixed(2)}</strong>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 10 }}
                  disabled={preview.collectionsCount === 0}
                  onClick={handlePostSettlement}
                >
                  <Plus size={16} /> Post Settlement
                </button>
              </div>
            )}
          </div>

          {settlements.map((s) => (
            <div key={s.id} className="card">
              <div className="row-between">
                <div>
                  <strong>
                    #{s.farmerCode} {s.farmerName}
                  </strong>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {s.periodFrom} → {s.periodTo}
                  </div>
                </div>
                <span className={`badge ${s.status === 'FullyPaid' ? 'green' : 'amber'}`}>{s.status}</span>
              </div>
              <div className="mini-grid">
                <div>
                  <span className="lbl">Gross</span>
                  <span className="val">₹{s.grossMilkValue.toFixed(0)}</span>
                </div>
                <div>
                  <span className="lbl">Adv Ded</span>
                  <span className="val">₹{s.advanceRecovered.toFixed(0)}</span>
                </div>
                <div>
                  <span className="lbl">Net</span>
                  <span className="val">₹{s.netPayable.toFixed(0)}</span>
                </div>
                <div>
                  <span className="lbl">Due</span>
                  <span className="val" style={{ color: 'var(--rose)' }}>
                    ₹{s.outstandingPayable.toFixed(0)}
                  </span>
                </div>
              </div>
              {s.outstandingPayable > 0 && (
                <div style={{ marginTop: 8, textAlign: 'right' }}>
                  <button type="button" className="btn-sm green" onClick={() => handlePaySettlement(s)}>
                    Pay Full Cash (₹{s.outstandingPayable.toFixed(0)})
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}

      {/* RATES (OWNER ONLY) */}
      {isOwner && subTab === 'rates' && (
        <>
          <form
            className="card"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createRate({
                  milkType: newRate.milkType,
                  isFlat: newRate.isFlat,
                  minFat: newRate.isFlat ? undefined : parseFloat(newRate.minFat) || 0,
                  maxFat: newRate.isFlat ? undefined : parseFloat(newRate.maxFat) || 0,
                  rate: parseFloat(newRate.rate) || 0,
                });
                notify('Rate slab added!');
                api.getRates().then(setRates).catch(() => {});
              } catch (err: any) {
                notify(err.message, 'error');
              }
            }}
          >
            <div className="card-title">Add Milk Rate Slab</div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Milk Type</label>
                <select
                  className="input-box"
                  value={newRate.milkType}
                  onChange={(e) => setNewRate({ ...newRate, milkType: e.target.value })}
                >
                  <option value="Buffalo">Buffalo</option>
                  <option value="Cow">Cow</option>
                </select>
              </div>
              <div>
                <label className="form-label">Rate (₹ / L)</label>
                <input
                  required
                  type="number"
                  step="0.5"
                  className="input-box"
                  value={newRate.rate}
                  onChange={(e) => setNewRate({ ...newRate, rate: e.target.value })}
                />
              </div>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Min Fat %</label>
                <input
                  type="number"
                  step="0.1"
                  disabled={newRate.isFlat}
                  className="input-box"
                  value={newRate.minFat}
                  onChange={(e) => setNewRate({ ...newRate, minFat: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Max Fat %</label>
                <input
                  type="number"
                  step="0.1"
                  disabled={newRate.isFlat}
                  className="input-box"
                  value={newRate.maxFat}
                  onChange={(e) => setNewRate({ ...newRate, maxFat: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary btn-blue">
              Save Rate Slab
            </button>
          </form>

          {rates.map((r) => (
            <div key={r.id} className="card row-between">
              <div>
                <span className={`badge ${r.milkType === 'Buffalo' ? 'amber' : 'blue'}`} style={{ marginRight: 6 }}>
                  {r.milkType}
                </span>
                <strong>
                  {r.isFlat ? 'Flat Rate' : `Fat ${r.minFat}% – ${r.maxFat}%`}
                </strong>
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--emerald)', marginTop: 2 }}>
                  ₹{Number(r.isFlat ? r.flatRate : r.rate).toFixed(2)} / L
                </div>
              </div>
              <button
                type="button"
                className="btn-sm"
                style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}
                onClick={async () => {
                  await api.deleteRate(r.id);
                  notify('Rate slab deleted.');
                  api.getRates().then(setRates).catch(() => {});
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </>
      )}

      {/* Add Farmer Modal */}
      {showAddFarmer && (
        <div className="modal-backdrop" onClick={() => setShowAddFarmer(false)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateFarmer}>
            <h3 style={{ marginBottom: 12 }}>Add Farmer</h3>
            {farmerError && (
              <div
                style={{
                  background: 'var(--rose-soft)',
                  color: 'var(--rose)',
                  padding: '8px 10px',
                  borderRadius: 9,
                  fontSize: 12,
                  fontWeight: 700,
                  marginBottom: 10,
                }}
              >
                {farmerError}
              </div>
            )}
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Code</label>
                <input
                  required
                  className="input-box"
                  placeholder="F105"
                  value={newFarmer.farmerCode}
                  onChange={(e) => setNewFarmer({ ...newFarmer, farmerCode: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Milk Type</label>
                <select
                  className="input-box"
                  value={newFarmer.milkType}
                  onChange={(e) => setNewFarmer({ ...newFarmer, milkType: e.target.value })}
                >
                  <option value="Buffalo">Buffalo</option>
                  <option value="Cow">Cow</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                required
                className="input-box"
                value={newFarmer.name}
                onChange={(e) => setNewFarmer({ ...newFarmer, name: e.target.value })}
              />
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Village</label>
                <input
                  className="input-box"
                  value={newFarmer.village}
                  onChange={(e) => setNewFarmer({ ...newFarmer, village: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Mobile</label>
                <input
                  className="input-box"
                  value={newFarmer.mobile}
                  onChange={(e) => setNewFarmer({ ...newFarmer, mobile: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary" disabled={savingFarmer}>
              {savingFarmer ? 'Saving...' : 'Save Farmer'}
            </button>
          </form>
        </div>
      )}

      {/* Advance Modal */}
      {advanceFarmer && (
        <div className="modal-backdrop" onClick={() => setAdvanceFarmer(null)}>
          <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateAdvance}>
            <h3 style={{ marginBottom: 4 }}>Advance: {advanceFarmer.name}</h3>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
              Current Balance: ₹{advanceFarmer.advanceBalance.toFixed(2)}
            </p>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Type</label>
                <select
                  className="input-box"
                  value={advType}
                  onChange={(e) => setAdvType(e.target.value as any)}
                >
                  <option value="Disbursement">Give Advance</option>
                  <option value="DirectRepayment">Cash Repay</option>
                </select>
              </div>
              <div>
                <label className="form-label">Amount (₹)</label>
                <input
                  type="number"
                  required
                  className="input-box"
                  value={advAmount}
                  onChange={(e) => setAdvAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Recovery Rule</label>
                <select
                  className="input-box"
                  value={advRecType}
                  onChange={(e) => setAdvRecType(e.target.value as any)}
                >
                  <option value="PercentOfGross">% of Bill</option>
                  <option value="FixedPerLitre">₹ per Litre</option>
                  <option value="None">None</option>
                </select>
              </div>
              <div>
                <label className="form-label">Rule Value</label>
                <input
                  type="number"
                  className="input-box"
                  disabled={advRecType === 'None'}
                  value={advRecValue}
                  onChange={(e) => setAdvRecValue(e.target.value)}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                className="input-box"
                placeholder="Optional note"
                value={advNotes}
                onChange={(e) => setAdvNotes(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary">
              Record Advance
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
