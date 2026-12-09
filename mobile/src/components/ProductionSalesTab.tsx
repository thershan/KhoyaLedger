import React, { useEffect, useState } from 'react';
import { Flame, Package, ShoppingBag } from 'lucide-react';
import { api } from '../api';
import { t } from '../i18n';
import { Customer, Lang, ProductionBatch, SaleItem } from '../types';

interface Props {
  lang: Lang;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onUpdated: () => void;
}

export const ProductionSalesTab: React.FC<Props> = ({ lang, notify, onUpdated }) => {
  const tr = t(lang);
  const [subTab, setSubTab] = useState<'batches' | 'sales'>('batches');
  const [stockKg, setStockKg] = useState(0);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<SaleItem[]>([]);

  // New Batch Form
  const [milkUsed, setMilkUsed] = useState('100');
  const [khoyaProduced, setKhoyaProduced] = useState('22');
  const [woodCost, setWoodCost] = useState('350');
  const [labourCost, setLabourCost] = useState('400');

  // New Sale Form
  const [customerId, setCustomerId] = useState<number>(0);
  const [saleQty, setSaleQty] = useState('10');
  const [salePrice, setSalePrice] = useState('320');

  const loadAll = async () => {
    try {
      const [bRes, cRes, sRes] = await Promise.all([api.getBatches(), api.getCustomers(), api.getSales()]);
      setStockKg(bRes.currentStock);
      setBatches(bRes.batches);
      setCustomers(cRes);
      if (cRes.length > 0 && customerId === 0) setCustomerId(cRes[0].id);
      setSales(sRes);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const liveYield =
    parseFloat(milkUsed) > 0
      ? Math.round(((parseFloat(khoyaProduced) || 0) / parseFloat(milkUsed)) * 1000) / 10
      : 0;

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createBatch({
        milkUsedLitres: parseFloat(milkUsed) || 0,
        khoyaProducedKg: parseFloat(khoyaProduced) || 0,
        woodCostRs: parseFloat(woodCost) || 0,
        labourCostRs: parseFloat(labourCost) || 0,
        transportCostRs: 0,
        otherCostRs: 0,
      });
      notify(`Batch ${res.batchNumber} posted! Stock: ${res.currentStock.toFixed(2)} kg`);
      loadAll();
      onUpdated();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createSale({
        customerId,
        quantityKg: parseFloat(saleQty) || 0,
        pricePerKg: parseFloat(salePrice) || 0,
      });
      notify(`Invoice ${res.invoiceNumber} dispatched! Total ₹${res.totalAmount.toFixed(0)}`);
      loadAll();
      onUpdated();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  const handlePaySale = async (sale: SaleItem) => {
    try {
      await api.paySale(sale.id, sale.outstandingAmount, 'Cash');
      notify(`Payment received for ${sale.invoiceNumber}`);
      loadAll();
      onUpdated();
    } catch (err: any) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="list-stack">
      {/* Stock Banner */}
      <div className="kpi-box amber row-between">
        <div>
          <div className="kpi-label">{tr.khoyaStock}</div>
          <div className="kpi-num">{stockKg.toFixed(2)} kg</div>
        </div>
        <Package size={28} color="#d97706" />
      </div>

      <div className="segment-row">
        <button
          type="button"
          className={`segment-btn ${subTab === 'batches' ? 'active' : ''}`}
          onClick={() => setSubTab('batches')}
        >
          <Flame size={15} /> {tr.batches}
        </button>
        <button
          type="button"
          className={`segment-btn ${subTab === 'sales' ? 'active' : ''}`}
          onClick={() => setSubTab('sales')}
        >
          <ShoppingBag size={15} /> {tr.sales}
        </button>
      </div>

      {subTab === 'batches' && (
        <>
          <form className="card" onSubmit={handleCreateBatch}>
            <div className="card-title">
              <span>New Kadhai Batch</span>
              <span className={`badge ${liveYield >= 20 ? 'green' : 'amber'}`}>Yield: {liveYield}%</span>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Milk Used (L)</label>
                <input
                  type="number"
                  step="0.1"
                  className="input-box"
                  value={milkUsed}
                  onChange={(e) => setMilkUsed(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Khoya Produced (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  className="input-box"
                  value={khoyaProduced}
                  onChange={(e) => setKhoyaProduced(e.target.value)}
                />
              </div>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Fuel / Wood (₹)</label>
                <input
                  type="number"
                  className="input-box"
                  value={woodCost}
                  onChange={(e) => setWoodCost(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Labour (₹)</label>
                <input
                  type="number"
                  className="input-box"
                  value={labourCost}
                  onChange={(e) => setLabourCost(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary">
              Post Batch & Add Stock
            </button>
          </form>

          {batches.map((b) => (
            <div key={b.id} className="card">
              <div className="row-between">
                <strong>{b.batchNumber}</strong>
                <span className="badge green">{b.status}</span>
              </div>
              <div className="mini-grid">
                <div>
                  <span className="lbl">Milk</span>
                  <span className="val">{b.milkUsedLitres} L</span>
                </div>
                <div>
                  <span className="lbl">Khoya</span>
                  <span className="val">{b.khoyaProducedKg} kg</span>
                </div>
                <div>
                  <span className="lbl">Yield</span>
                  <span className="val">{b.yieldPercent}%</span>
                </div>
                <div>
                  <span className="lbl">Cost/kg</span>
                  <span className="val">₹{b.costPerKg.toFixed(0)}</span>
                </div>
              </div>
            </div>
          ))}
        </>
      )}

      {subTab === 'sales' && (
        <>
          <form className="card" onSubmit={handleCreateSale}>
            <div className="card-title">
              <span>Dispatch Khoya Sale</span>
              <span className="badge blue">
                Total: ₹{((parseFloat(saleQty) || 0) * (parseFloat(salePrice) || 0)).toFixed(0)}
              </span>
            </div>
            <div className="form-group">
              <label className="form-label">Customer / Halwai</label>
              <select
                className="input-box"
                value={customerId}
                onChange={(e) => setCustomerId(Number(e.target.value))}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobile})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label">Quantity (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  className="input-box"
                  value={saleQty}
                  onChange={(e) => setSaleQty(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Rate (₹ / kg)</label>
                <input
                  type="number"
                  className="input-box"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="btn-primary btn-blue">
              Create & Dispatch Sale
            </button>
          </form>

          {sales.map((s) => (
            <div key={s.id} className="card">
              <div className="row-between">
                <div>
                  <strong>{s.customerName}</strong>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {s.invoiceNumber} · {s.saleDate}
                  </div>
                </div>
                <span className={`badge ${s.status === 'FullyPaid' ? 'green' : 'amber'}`}>{s.status}</span>
              </div>
              <div className="mini-grid">
                <div>
                  <span className="lbl">Qty</span>
                  <span className="val">{s.quantityKg} kg</span>
                </div>
                <div>
                  <span className="lbl">Rate</span>
                  <span className="val">₹{s.pricePerKg}</span>
                </div>
                <div>
                  <span className="lbl">Total</span>
                  <span className="val">₹{s.totalAmount.toFixed(0)}</span>
                </div>
                <div>
                  <span className="lbl">Due</span>
                  <span className="val" style={{ color: 'var(--rose)' }}>
                    ₹{s.outstandingAmount.toFixed(0)}
                  </span>
                </div>
              </div>
              {s.outstandingAmount > 0 && (
                <div style={{ marginTop: 8, textAlign: 'right' }}>
                  <button type="button" className="btn-sm green" onClick={() => handlePaySale(s)}>
                    Mark Paid (₹{s.outstandingAmount.toFixed(0)})
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
};
