import { localDb } from './localDb';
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

const SERVER_URL_KEY = 'khoya_server_url';
const TOKEN_KEY = 'khoya_auth_token';
const USER_KEY = 'khoya_auth_user';
const OFFLINE_MODE_KEY = 'khoya_offline_mode';

const CLOUD_SERVER_URL = 'https://khoyaledger-2.onrender.com';

function detectDefaultServerUrl(): string {
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved && saved !== 'http://localhost:5000') return saved;
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && window.location.port !== '5173' && window.location.hostname !== 'localhost') {
    return window.location.origin;
  }
  if (typeof window !== 'undefined' && window.location.port === '5000') {
    return window.location.origin;
  }
  return CLOUD_SERVER_URL;
}

class ApiClient {
  public serverUrl: string = detectDefaultServerUrl();
  public isOnline = false;
  public offlineMode: boolean = localStorage.getItem(OFFLINE_MODE_KEY) === 'true';
  public onUnauthorized?: () => void;

  setOfflineMode(enabled: boolean) {
    this.offlineMode = enabled;
    localStorage.setItem(OFFLINE_MODE_KEY, String(enabled));
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getSavedUser(): AuthUser | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }

  saveAuth(token: string, user: AuthUser) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  setServerUrl(url: string) {
    let clean = url.trim().replace(/\/+$/, '');
    if (clean && !clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'http://' + clean;
    }
    this.serverUrl = clean || 'http://localhost:5000';
    localStorage.setItem(SERVER_URL_KEY, this.serverUrl);
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((init?.headers as Record<string, string>) || {}),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${this.serverUrl}${path}`, {
      ...init,
      headers,
    });

    if (res.status === 401 && !path.includes('/auth/login')) {
      this.clearAuth();
      this.onUnauthorized?.();
      throw new Error('Session expired. Please sign in again.');
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `HTTP ${res.status}`);
    }
    return res.json() as Promise<T>;
  }

  async ping(): Promise<boolean> {
    if (this.offlineMode) {
      this.isOnline = true;
      return true;
    }
    try {
      const res = await this.request<{ status: string }>('/api/mobile/ping');
      this.isOnline = res.status === 'online';
      return this.isOnline;
    } catch {
      this.isOnline = false;
      return false;
    }
  }

  async login(userName: string, password: string): Promise<{ token: string; user: AuthUser }> {
    if (this.offlineMode) {
      const res = localDb.login(userName, password);
      this.saveAuth(res.token, res.user);
      return res;
    }
    const res = await this.request<{ token: string; user: AuthUser }>('/api/mobile/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userName, password }),
    });
    this.saveAuth(res.token, res.user);
    return res;
  }

  async getUsers(): Promise<StaffUser[]> {
    if (this.offlineMode) return localDb.getUsers();
    return this.request<StaffUser[]>('/api/mobile/auth/users');
  }

  async createUser(payload: {
    userName: string;
    password: string;
    displayName: string;
    role: 'Owner' | 'Collector';
  }): Promise<StaffUser> {
    if (this.offlineMode) return localDb.createUser(payload);
    return this.request<StaffUser>('/api/mobile/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteUser(id: string): Promise<void> {
    if (this.offlineMode) return localDb.deleteUser(id);
    await this.request(`/api/mobile/auth/users/${id}`, { method: 'DELETE' });
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    if (this.offlineMode) {
      const u = this.getSavedUser();
      if (!u) throw new Error('Not logged in');
      return localDb.changePassword(u.id, currentPassword, newPassword);
    }
    await this.request('/api/mobile/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async resetUserPassword(id: string, newPassword: string): Promise<void> {
    if (this.offlineMode) return localDb.resetUserPassword(id, newPassword);
    await this.request(`/api/mobile/auth/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }

  async getDashboard(): Promise<DashboardStats> {
    if (this.offlineMode) return localDb.getDashboard();
    return this.request<DashboardStats>('/api/mobile/dashboard');
  }

  async getFarmers(): Promise<Farmer[]> {
    if (this.offlineMode) return localDb.getFarmers(this.getSavedUser()?.role === 'Owner');
    return this.request<Farmer[]>('/api/mobile/farmers');
  }

  async createFarmer(payload: {
    farmerCode: string;
    name: string;
    village: string;
    mobile: string;
    milkType: string;
  }): Promise<Farmer> {
    if (this.offlineMode) return localDb.createFarmer(payload);
    return this.request<Farmer>('/api/mobile/farmers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteFarmer(id: number): Promise<void> {
    if (this.offlineMode) return localDb.deleteFarmer(id);
    await this.request(`/api/mobile/farmers/${id}`, { method: 'DELETE' });
  }

  async previewRate(milkType: string, fat: number): Promise<{ rate: number; slabId: number | null }> {
    if (this.offlineMode) return localDb.previewRate(milkType, fat);
    const q = new URLSearchParams({ milkType, fat: String(fat) });
    return this.request(`/api/mobile/rate-preview?${q.toString()}`);
  }

  async saveCollection(payload: {
    farmerId: number;
    litres: number;
    fat: number;
    shift: string;
    autoPost: boolean;
  }): Promise<CollectionSlip> {
    if (this.offlineMode) return localDb.saveCollection(payload);
    return this.request<CollectionSlip>('/api/mobile/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async postCollection(id: number): Promise<void> {
    if (this.offlineMode) return localDb.postCollection(id);
    await this.request(`/api/mobile/collections/${id}/post`, { method: 'POST' });
  }

  async deleteCollection(id: number): Promise<void> {
    if (this.offlineMode) return localDb.deleteCollection(id);
    await this.request(`/api/mobile/collections/${id}`, { method: 'DELETE' });
  }

  async getTodayCollections(shift = ''): Promise<CollectionSlip[]> {
    if (this.offlineMode) return localDb.getTodayCollections(shift);
    const q = shift ? `?shift=${encodeURIComponent(shift)}` : '';
    return this.request<CollectionSlip[]>(`/api/mobile/collections/today${q}`);
  }

  async createAdvance(payload: {
    farmerId: number;
    type: string;
    amount: number;
    recoveryType: string;
    recoveryValue?: number;
    notes?: string;
  }): Promise<{ id: number; farmerBalance: number }> {
    if (this.offlineMode) return localDb.createAdvance(payload);
    return this.request('/api/mobile/advances', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getBatches(): Promise<{ currentStock: number; batches: ProductionBatch[] }> {
    if (this.offlineMode) return localDb.getBatches();
    return this.request('/api/mobile/batches');
  }

  async createBatch(payload: {
    milkUsedLitres: number;
    khoyaProducedKg: number;
    woodCostRs: number;
    labourCostRs: number;
    transportCostRs: number;
    otherCostRs: number;
  }): Promise<{ id: number; batchNumber: string; yieldPercent: number; costPerKg: number; currentStock: number }> {
    if (this.offlineMode) return localDb.createBatch(payload);
    return this.request('/api/mobile/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteBatch(id: number): Promise<void> {
    if (this.offlineMode) return localDb.deleteBatch(id);
    await this.request(`/api/mobile/batches/${id}`, { method: 'DELETE' });
  }

  async getCustomers(): Promise<Customer[]> {
    if (this.offlineMode) return localDb.getCustomers();
    return this.request<Customer[]>('/api/mobile/customers');
  }

  async createCustomer(payload: { name: string; mobile: string; address: string }): Promise<Customer> {
    if (this.offlineMode) return localDb.createCustomer(payload);
    return this.request<Customer>('/api/mobile/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getSales(): Promise<SaleItem[]> {
    if (this.offlineMode) return localDb.getSales();
    return this.request<SaleItem[]>('/api/mobile/sales');
  }

  async createSale(payload: {
    customerId: number;
    quantityKg: number;
    pricePerKg: number;
  }): Promise<{ id: number; invoiceNumber: string; totalAmount: number; currentStock: number }> {
    if (this.offlineMode) return localDb.createSale(payload);
    return this.request('/api/mobile/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async paySale(id: number, amount: number, mode: string): Promise<void> {
    if (this.offlineMode) return localDb.paySale(id, amount);
    await this.request(`/api/mobile/sales/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount, mode }),
    });
  }

  async deleteSale(id: number): Promise<void> {
    if (this.offlineMode) return localDb.deleteSale(id);
    await this.request(`/api/mobile/sales/${id}`, { method: 'DELETE' });
  }

  async getSettlements(): Promise<SettlementItem[]> {
    if (this.offlineMode) return localDb.getSettlements();
    return this.request<SettlementItem[]>('/api/mobile/settlements');
  }

  async previewSettlement(farmerId: number, fromDate: string, toDate: string): Promise<SettlementPreview> {
    if (this.offlineMode) return localDb.previewSettlement(farmerId, fromDate, toDate);
    const q = new URLSearchParams({
      farmerId: String(farmerId),
      fromDate,
      toDate,
    });
    return this.request<SettlementPreview>(`/api/mobile/settlements/preview?${q.toString()}`);
  }

  async postSettlement(farmerId: number, fromDate: string, toDate: string): Promise<SettlementItem> {
    if (this.offlineMode) return localDb.postSettlement(farmerId, fromDate, toDate);
    return this.request<SettlementItem>('/api/mobile/settlements/post', {
      method: 'POST',
      body: JSON.stringify({ farmerId, fromDate, toDate }),
    });
  }

  async paySettlement(id: number, amount: number, mode: string): Promise<void> {
    if (this.offlineMode) return localDb.paySettlement(id, amount);
    await this.request(`/api/mobile/settlements/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount, mode }),
    });
  }

  async getRates(): Promise<import('./types').RateSlab[]> {
    if (this.offlineMode) return [];
    return this.request('/api/mobile/rates');
  }

  async createRate(payload: {
    milkType: string;
    isFlat: boolean;
    minFat?: number;
    maxFat?: number;
    rate: number;
  }): Promise<void> {
    if (this.offlineMode) return;
    await this.request('/api/mobile/rates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteRate(id: number): Promise<void> {
    if (this.offlineMode) return;
    await this.request(`/api/mobile/rates/${id}`, { method: 'DELETE' });
  }
}

export const api = new ApiClient();
