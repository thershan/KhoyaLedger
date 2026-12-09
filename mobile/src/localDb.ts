import {
  AuthUser,
  CollectionSlip,
  Customer,
  DashboardStats,
  Farmer,
  ProductionBatch,
  SaleItem,
  SettlementItem,
  SettlementPreview,
  StaffUser,
} from './types';

const DB_KEY = 'khoya_local_db_v1';

interface LocalUser extends StaffUser {
  password: string;
}

interface LocalCollection extends CollectionSlip {
  farmerId: number;
  date: string;
  settled: boolean;
}

interface LocalAdvance {
  id: number;
  farmerId: number;
  type: 'Disbursement' | 'DirectRepayment';
  amount: number;
  recoveryType: 'None' | 'FixedPerLitre' | 'PercentOfGross';
  recoveryValue?: number;
  notes?: string;
}

interface LocalDb {
  nextId: number;
  users: LocalUser[];
  farmers: Farmer[];
  collections: LocalCollection[];
  advances: LocalAdvance[];
  batches: ProductionBatch[];
  customers: Customer[];
  sales: SaleItem[];
  settlements: SettlementItem[];
  stockKg: number;
}

function defaultDb(): LocalDb {
  return {
    nextId: 100,
    users: [
      {
        id: 'u-owner',
        userName: 'owner@khoya',
        displayName: 'मालक (Owner)',
        role: 'Owner',
        isActive: true,
        password: 'Owner@123',
      },
      {
        id: 'u-collector',
        userName: 'collector@khoya',
        displayName: 'संकलक (Collector)',
        role: 'Collector',
        isActive: true,
        password: 'Collector@123',
      },
    ],
    farmers: [
      {
        id: 1,
        farmerCode: 'F001',
        name: 'राम पाटील',
        village: 'Shirpur',
        mobile: '9999999999',
        milkType: 'Buffalo',
        advanceBalance: 0,
        milkPayable: 0,
      },
    ],
    collections: [],
    advances: [],
    batches: [],
    customers: [
      {
        id: 1,
        name: 'रमेश व्यापारी',
        mobile: '9822012345',
        address: 'Main Market',
      },
    ],
    sales: [],
    settlements: [],
    stockKg: 0,
  };
}

function load(): LocalDb {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) {
    const db = defaultDb();
    save(db);
    return db;
  }
  try {
    return JSON.parse(raw) as LocalDb;
  } catch {
    const db = defaultDb();
    save(db);
    return db;
  }
}

function save(db: LocalDb) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

export const localDb = {
  login(userName: string, password: string): { token: string; user: AuthUser } {
    const db = load();
    const u = db.users.find(
      (x) => x.userName.toLowerCase() === userName.trim().toLowerCase() && x.isActive
    );
    if (!u || u.password !== password) {
      throw new Error('Invalid username or password.');
    }
    const user: AuthUser = { id: u.id, userName: u.userName, displayName: u.displayName, role: u.role };
    return { token: `local:${u.id}`, user };
  },

  changePassword(userId: string, currentPassword: string, newPassword: string) {
    const db = load();
    const u = db.users.find((x) => x.id === userId);
    if (!u || u.password !== currentPassword) throw new Error('Current password is incorrect.');
    u.password = newPassword;
    save(db);
  },

  resetUserPassword(userId: string, newPassword: string) {
    const db = load();
    const u = db.users.find((x) => x.id === userId);
    if (!u) throw new Error('User not found.');
    u.password = newPassword;
    save(db);
  },

  getUsers(): StaffUser[] {
    return load().users.map(({ password: _, ...rest }) => rest);
  },

  createUser(payload: { userName: string; password: string; displayName: string; role: 'Owner' | 'Collector' }): StaffUser {
    const db = load();
    if (db.users.some((u) => u.userName.toLowerCase() === payload.userName.trim().toLowerCase())) {
      throw new Error(`User '${payload.userName}' already exists.`);
    }
    const u: LocalUser = {
      id: `u-${++db.nextId}`,
      userName: payload.userName.trim(),
      displayName: payload.displayName.trim() || payload.userName.trim(),
      role: payload.role,
      isActive: true,
      password: payload.password,
    };
    db.users.push(u);
    save(db);
    const { password: _, ...rest } = u;
    return rest;
  },

  deleteUser(id: string) {
    const db = load();
    const u = db.users.find((x) => x.id === id);
    if (u) u.isActive = false;
    save(db);
  },

  getDashboard(): DashboardStats {
    const db = load();
    const today = todayStr();
    const todayCols = db.collections.filter((c) => c.date === today);
    const morningLitres = todayCols.filter((c) => c.shift === 'Morning').reduce((s, c) => s + c.litres, 0);
    const eveningLitres = todayCols.filter((c) => c.shift === 'Evening').reduce((s, c) => s + c.litres, 0);
    const totalGross = todayCols.reduce((s, c) => s + c.grossValue, 0);
    const pendingCollections = todayCols.filter((c) => c.status === 'Pending').length;
    const totalAdvanceOutstanding = db.farmers.reduce((s, f) => s + f.advanceBalance, 0);
    const totalMilkPayable = db.farmers.reduce((s, f) => s + f.milkPayable, 0);
    const totalReceivables = db.sales.reduce((s, x) => s + x.outstandingAmount, 0);
    const totalSalesRevenue = db.sales.reduce((s, x) => s + x.totalAmount, 0);
    const totalMilkSpend = db.collections.filter((c) => c.status === 'Posted').reduce((s, c) => s + c.grossValue, 0);
    const totalProductionCost = db.batches.reduce((s, b) => s + (b.totalCostRs || 0), 0);

    return {
      date: today,
      morningLitres,
      eveningLitres,
      totalLitres: morningLitres + eveningLitres,
      totalGross,
      pendingCollections,
      activeFarmers: db.farmers.length,
      totalAdvanceOutstanding,
      totalMilkPayable,
      khoyaStock: db.stockKg,
      totalReceivables,
      totalSalesRevenue,
      totalMilkSpend,
      totalProductionCost,
      estimatedNetProfit: Math.round((totalSalesRevenue - totalMilkSpend - totalProductionCost) * 100) / 100,
      recentBatches: db.batches.slice(0, 3),
    };
  },

  getFarmers(isOwner: boolean): Farmer[] {
    return load().farmers.map((f) => ({
      ...f,
      advanceBalance: isOwner ? f.advanceBalance : 0,
      milkPayable: isOwner ? f.milkPayable : 0,
    }));
  },

  createFarmer(payload: { farmerCode: string; name: string; village: string; mobile: string; milkType: string }): Farmer {
    const db = load();
    if (db.farmers.some((f) => f.farmerCode.toLowerCase() === payload.farmerCode.trim().toLowerCase())) {
      throw new Error(`Farmer code '${payload.farmerCode}' already exists.`);
    }
    const f: Farmer = {
      id: ++db.nextId,
      farmerCode: payload.farmerCode.trim(),
      name: payload.name.trim(),
      village: payload.village.trim(),
      mobile: payload.mobile.trim(),
      milkType: payload.milkType || 'Buffalo',
      advanceBalance: 0,
      milkPayable: 0,
    };
    db.farmers.push(f);
    save(db);
    return f;
  },

  deleteFarmer(id: number) {
    const db = load();
    db.farmers = db.farmers.filter((f) => f.id !== id);
    save(db);
  },

  previewRate(milkType: string, fat: number): { rate: number; slabId: number | null; isFlat?: boolean; minFat?: number | null; maxFat?: number | null } {
    if (milkType === 'Buffalo') {
      if (fat < 5.0) return { rate: 38, slabId: 1, isFlat: false, minFat: 0, maxFat: 4.99 };
      if (fat < 6.0) return { rate: 44, slabId: 2, isFlat: false, minFat: 5.0, maxFat: 5.99 };
      if (fat < 7.0) return { rate: 52, slabId: 3, isFlat: false, minFat: 6.0, maxFat: 6.99 };
      if (fat < 8.0) return { rate: 60, slabId: 4, isFlat: false, minFat: 7.0, maxFat: 7.99 };
      return { rate: 68, slabId: 5, isFlat: false, minFat: 8.0, maxFat: 15.0 };
    }
    if (fat < 3.5) return { rate: 28, slabId: 6, isFlat: false, minFat: 0, maxFat: 3.49 };
    if (fat < 4.5) return { rate: 34, slabId: 7, isFlat: false, minFat: 3.5, maxFat: 4.49 };
    if (fat < 5.5) return { rate: 40, slabId: 8, isFlat: false, minFat: 4.5, maxFat: 5.49 };
    return { rate: 46, slabId: 9, isFlat: false, minFat: 5.5, maxFat: 15.0 };
  },

  saveCollection(payload: { farmerId: number; litres: number; fat: number; shift: string; autoPost: boolean }): CollectionSlip {
    const db = load();
    const farmer = db.farmers.find((f) => f.id === payload.farmerId);
    if (!farmer) throw new Error('Farmer not found.');
    const { rate } = this.previewRate(farmer.milkType, payload.fat);
    const gross = Math.round(payload.litres * rate * 100) / 100;
    const today = todayStr();
    const count = db.collections.filter((c) => c.date === today).length + 1;
    const slip: LocalCollection = {
      id: ++db.nextId,
      farmerId: farmer.id,
      date: today,
      receiptNumber: `RC${today.replace(/-/g, '')}${String(count).padStart(4, '0')}`,
      farmerCode: farmer.farmerCode,
      farmerName: farmer.name,
      litres: payload.litres,
      fat: payload.fat,
      appliedRate: rate,
      grossValue: gross,
      shift: payload.shift || 'Morning',
      status: payload.autoPost ? 'Posted' : 'Pending',
      settled: false,
    };
    db.collections.unshift(slip);
    if (payload.autoPost) {
      farmer.milkPayable = Math.round((farmer.milkPayable + gross) * 100) / 100;
    }
    save(db);
    return slip;
  },

  postCollection(id: number) {
    const db = load();
    const col = db.collections.find((c) => c.id === id);
    if (!col) throw new Error('Collection not found.');
    if (col.status !== 'Posted') {
      col.status = 'Posted';
      const farmer = db.farmers.find((f) => f.id === col.farmerId);
      if (farmer) farmer.milkPayable = Math.round((farmer.milkPayable + col.grossValue) * 100) / 100;
      save(db);
    }
  },

  deleteCollection(id: number) {
    const db = load();
    const col = db.collections.find((c) => c.id === id);
    if (!col) return;
    if (col.settled) throw new Error('Cannot delete: already settled.');
    if (col.status === 'Posted') {
      const farmer = db.farmers.find((f) => f.id === col.farmerId);
      if (farmer) farmer.milkPayable = Math.max(0, Math.round((farmer.milkPayable - col.grossValue) * 100) / 100);
    }
    db.collections = db.collections.filter((c) => c.id !== id);
    save(db);
  },

  getTodayCollections(shift = ''): CollectionSlip[] {
    const today = todayStr();
    return load().collections.filter((c) => c.date === today && (!shift || c.shift === shift));
  },

  createAdvance(payload: {
    farmerId: number;
    type: string;
    amount: number;
    recoveryType: string;
    recoveryValue?: number;
    notes?: string;
  }) {
    const db = load();
    const farmer = db.farmers.find((f) => f.id === payload.farmerId);
    if (!farmer) throw new Error('Farmer not found.');
    db.advances.unshift({
      id: ++db.nextId,
      farmerId: farmer.id,
      type: payload.type as any,
      amount: payload.amount,
      recoveryType: payload.recoveryType as any,
      recoveryValue: payload.recoveryValue,
      notes: payload.notes,
    });
    if (payload.type === 'Disbursement') {
      farmer.advanceBalance = Math.round((farmer.advanceBalance + payload.amount) * 100) / 100;
    } else {
      farmer.advanceBalance = Math.max(0, Math.round((farmer.advanceBalance - payload.amount) * 100) / 100);
    }
    save(db);
    return { id: db.nextId, farmerBalance: farmer.advanceBalance };
  },

  getBatches() {
    const db = load();
    return { currentStock: db.stockKg, batches: db.batches };
  },

  createBatch(payload: {
    milkUsedLitres: number;
    khoyaProducedKg: number;
    woodCostRs: number;
    labourCostRs: number;
    transportCostRs: number;
    otherCostRs: number;
  }) {
    const db = load();
    const today = todayStr();
    const totalCost = Math.round((payload.woodCostRs + payload.labourCostRs + payload.transportCostRs + payload.otherCostRs) * 100) / 100;
    const costPerKg = payload.khoyaProducedKg > 0 ? Math.round((totalCost / payload.khoyaProducedKg) * 100) / 100 : 0;
    const yieldPercent = payload.milkUsedLitres > 0 ? Math.round((payload.khoyaProducedKg / payload.milkUsedLitres) * 10000) / 100 : 0;
    const batch: ProductionBatch = {
      id: ++db.nextId,
      batchNumber: `B${today.replace(/-/g, '')}${String(db.batches.length + 1).padStart(3, '0')}`,
      batchDate: today,
      milkUsedLitres: payload.milkUsedLitres,
      khoyaProducedKg: payload.khoyaProducedKg,
      yieldPercent,
      totalCostRs: totalCost,
      costPerKg,
      status: 'Posted',
    };
    db.batches.unshift(batch);
    db.stockKg = Math.round((db.stockKg + payload.khoyaProducedKg) * 100) / 100;
    save(db);
    return { id: batch.id, batchNumber: batch.batchNumber, yieldPercent, costPerKg, currentStock: db.stockKg };
  },

  deleteBatch(id: number) {
    const db = load();
    const b = db.batches.find((x) => x.id === id);
    if (!b) return;
    db.stockKg = Math.max(0, Math.round((db.stockKg - b.khoyaProducedKg) * 100) / 100);
    db.batches = db.batches.filter((x) => x.id !== id);
    save(db);
  },

  getCustomers(): Customer[] {
    return load().customers;
  },

  createCustomer(payload: { name: string; mobile: string; address: string }): Customer {
    const db = load();
    const c: Customer = { id: ++db.nextId, ...payload };
    db.customers.push(c);
    save(db);
    return c;
  },

  getSales(): SaleItem[] {
    return load().sales;
  },

  createSale(payload: { customerId: number; quantityKg: number; pricePerKg: number }) {
    const db = load();
    if (payload.quantityKg > db.stockKg) {
      throw new Error(`Insufficient stock. Available: ${db.stockKg.toFixed(2)} kg.`);
    }
    const cust = db.customers.find((c) => c.id === payload.customerId);
    const today = todayStr();
    const total = Math.round(payload.quantityKg * payload.pricePerKg * 100) / 100;
    const sale: SaleItem = {
      id: ++db.nextId,
      invoiceNumber: `INV${today.replace(/-/g, '')}${String(db.sales.length + 1).padStart(4, '0')}`,
      saleDate: today,
      customerName: cust?.name || 'Walk-in',
      quantityKg: payload.quantityKg,
      pricePerKg: payload.pricePerKg,
      totalAmount: total,
      amountReceived: 0,
      outstandingAmount: total,
      status: 'Pending',
      deliveryStatus: 'Delivered',
    };
    db.sales.unshift(sale);
    db.stockKg = Math.max(0, Math.round((db.stockKg - payload.quantityKg) * 100) / 100);
    save(db);
    return { id: sale.id, invoiceNumber: sale.invoiceNumber, totalAmount: total, currentStock: db.stockKg };
  },

  paySale(id: number, amount: number) {
    const db = load();
    const sale = db.sales.find((s) => s.id === id);
    if (!sale) return;
    sale.amountReceived = Math.round((sale.amountReceived + amount) * 100) / 100;
    sale.outstandingAmount = Math.max(0, Math.round((sale.totalAmount - sale.amountReceived) * 100) / 100);
    sale.status = sale.outstandingAmount === 0 ? 'FullyPaid' : 'PartiallyPaid';
    save(db);
  },

  deleteSale(id: number) {
    const db = load();
    const sale = db.sales.find((s) => s.id === id);
    if (!sale) return;
    db.stockKg = Math.round((db.stockKg + sale.quantityKg) * 100) / 100;
    db.sales = db.sales.filter((s) => s.id !== id);
    save(db);
  },

  getSettlements(): SettlementItem[] {
    return load().settlements;
  },

  previewSettlement(farmerId: number, fromDate: string, toDate: string): SettlementPreview {
    const db = load();
    const farmer = db.farmers.find((f) => f.id === farmerId);
    if (!farmer) throw new Error('Farmer not found.');
    const cols = db.collections.filter(
      (c) => c.farmerId === farmerId && c.status === 'Posted' && !c.settled && c.date >= fromDate && c.date <= toDate
    );
    const gross = cols.reduce((s, c) => s + c.grossValue, 0);
    const rule = db.advances.find((a) => a.farmerId === farmerId && a.recoveryType !== 'None');
    let computed = 0;
    if (rule && rule.recoveryValue) {
      const litres = cols.reduce((s, c) => s + c.litres, 0);
      computed =
        rule.recoveryType === 'FixedPerLitre'
          ? litres * rule.recoveryValue
          : (gross * rule.recoveryValue) / 100;
    }
    const recovered = Math.round(Math.min(farmer.advanceBalance, Math.min(computed, gross)) * 100) / 100;
    return {
      farmerId,
      farmerName: farmer.name,
      farmerAdvanceBalance: farmer.advanceBalance,
      collectionsCount: cols.length,
      periodFrom: fromDate,
      periodTo: toDate,
      grossMilkValue: Math.round(gross * 100) / 100,
      advanceRecovered: recovered,
      netPayable: Math.round((gross - recovered) * 100) / 100,
    };
  },

  postSettlement(farmerId: number, fromDate: string, toDate: string): SettlementItem {
    const db = load();
    const farmer = db.farmers.find((f) => f.id === farmerId);
    if (!farmer) throw new Error('Farmer not found.');
    const p = this.previewSettlement(farmerId, fromDate, toDate);
    db.collections
      .filter((c) => c.farmerId === farmerId && c.status === 'Posted' && !c.settled && c.date >= fromDate && c.date <= toDate)
      .forEach((c) => {
        c.settled = true;
      });
    farmer.advanceBalance = Math.max(0, Math.round((farmer.advanceBalance - p.advanceRecovered) * 100) / 100);
    farmer.milkPayable = Math.max(0, Math.round((farmer.milkPayable - p.grossMilkValue) * 100) / 100);
    const item: SettlementItem = {
      id: ++db.nextId,
      farmerId,
      farmerName: farmer.name,
      farmerCode: farmer.farmerCode,
      periodFrom: fromDate,
      periodTo: toDate,
      grossMilkValue: p.grossMilkValue,
      advanceRecovered: p.advanceRecovered,
      netPayable: p.netPayable,
      amountPaid: 0,
      outstandingPayable: p.netPayable,
      status: 'Posted',
    };
    db.settlements.unshift(item);
    save(db);
    return item;
  },

  paySettlement(id: number, amount: number) {
    const db = load();
    const s = db.settlements.find((x) => x.id === id);
    if (!s) return;
    s.amountPaid = Math.round((s.amountPaid + amount) * 100) / 100;
    s.outstandingPayable = Math.max(0, Math.round((s.netPayable - s.amountPaid) * 100) / 100);
    s.status = s.outstandingPayable === 0 ? 'FullyPaid' : 'PartiallyPaid';
    save(db);
  },
};
