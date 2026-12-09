export type Lang = 'mr' | 'en';
export type UserRole = 'Owner' | 'Collector';
export type MainTab = 'intake' | 'ledgers' | 'production' | 'dashboard' | 'settings';

export interface AuthUser {
  id: string;
  userName: string;
  displayName: string;
  role: UserRole;
}

export interface StaffUser {
  id: string;
  userName: string;
  displayName: string;
  isActive: boolean;
  role: UserRole;
}

export interface Farmer {
  id: number;
  farmerCode: string;
  name: string;
  village: string;
  mobile: string;
  milkType: 'Cow' | 'Buffalo' | string;
  advanceBalance: number;
  milkPayable: number;
}

export interface CollectionSlip {
  id: number;
  receiptNumber: string;
  farmerCode: string;
  farmerName: string;
  litres: number;
  fat: number;
  appliedRate: number;
  grossValue: number;
  shift: string;
  status: string;
}

export interface DashboardStats {
  date: string;
  morningLitres: number;
  eveningLitres: number;
  totalLitres: number;
  totalGross: number;
  pendingCollections: number;
  activeFarmers: number;
  totalAdvanceOutstanding: number;
  totalMilkPayable: number;
  khoyaStock: number;
  totalReceivables: number;
  totalSalesRevenue: number;
  totalMilkSpend: number;
  totalProductionCost: number;
  estimatedNetProfit: number;
  recentBatches: ProductionBatch[];
}

export interface ProductionBatch {
  id: number;
  batchNumber: string;
  batchDate: string;
  milkUsedLitres: number;
  khoyaProducedKg: number;
  yieldPercent: number;
  woodCostRs?: number;
  labourCostRs?: number;
  transportCostRs?: number;
  otherCostRs?: number;
  totalCostRs?: number;
  costPerKg: number;
  status: string;
}

export interface Customer {
  id: number;
  name: string;
  mobile: string;
  address: string;
}

export interface SaleItem {
  id: number;
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  quantityKg: number;
  pricePerKg: number;
  totalAmount: number;
  amountReceived: number;
  outstandingAmount: number;
  status: string;
  deliveryStatus: string;
}

export interface SettlementItem {
  id: number;
  farmerId: number;
  farmerName: string;
  farmerCode: string;
  periodFrom: string;
  periodTo: string;
  grossMilkValue: number;
  advanceRecovered: number;
  netPayable: number;
  amountPaid: number;
  outstandingPayable: number;
  status: string;
}

export interface SettlementPreview {
  farmerId: number;
  farmerName: string;
  farmerAdvanceBalance: number;
  collectionsCount: number;
  periodFrom: string;
  periodTo: string;
  grossMilkValue: number;
  advanceRecovered: number;
  netPayable: number;
}

export interface RateSlab {
  id: number;
  milkType: string;
  isFlat: boolean;
  flatRate: number | null;
  minFat: number | null;
  maxFat: number | null;
  rate: number | null;
}
