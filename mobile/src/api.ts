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

function detectDefaultServerUrl(): string {
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved) return saved;
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && window.location.port !== '5173') {
    return window.location.origin;
  }
  return 'http://localhost:5000';
}

class ApiClient {
  public serverUrl: string = detectDefaultServerUrl();
  public isOnline = false;
  public onUnauthorized?: () => void;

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
    const res = await this.request<{ token: string; user: AuthUser }>('/api/mobile/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userName, password }),
    });
    this.saveAuth(res.token, res.user);
    return res;
  }

  async getUsers(): Promise<StaffUser[]> {
    return this.request<StaffUser[]>('/api/mobile/auth/users');
  }

  async createUser(payload: {
    userName: string;
    password: string;
    displayName: string;
    role: 'Owner' | 'Collector';
  }): Promise<StaffUser> {
    return this.request<StaffUser>('/api/mobile/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteUser(id: string): Promise<void> {
    await this.request(`/api/mobile/auth/users/${id}`, { method: 'DELETE' });
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.request('/api/mobile/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async resetUserPassword(id: string, newPassword: string): Promise<void> {
    await this.request(`/api/mobile/auth/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  }

  async getDashboard(): Promise<DashboardStats> {
    return this.request<DashboardStats>('/api/mobile/dashboard');
  }

  async getFarmers(): Promise<Farmer[]> {
    return this.request<Farmer[]>('/api/mobile/farmers');
  }

  async createFarmer(payload: {
    farmerCode: string;
    name: string;
    village: string;
    mobile: string;
    milkType: string;
  }): Promise<Farmer> {
    return this.request<Farmer>('/api/mobile/farmers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteFarmer(id: number): Promise<void> {
    await this.request(`/api/mobile/farmers/${id}`, { method: 'DELETE' });
  }

  async previewRate(milkType: string, fat: number): Promise<{ rate: number; slabId: number | null }> {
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
    return this.request<CollectionSlip>('/api/mobile/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async postCollection(id: number): Promise<void> {
    await this.request(`/api/mobile/collections/${id}/post`, { method: 'POST' });
  }

  async deleteCollection(id: number): Promise<void> {
    await this.request(`/api/mobile/collections/${id}`, { method: 'DELETE' });
  }

  async getTodayCollections(shift = ''): Promise<CollectionSlip[]> {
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
    return this.request('/api/mobile/advances', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getBatches(): Promise<{ currentStock: number; batches: ProductionBatch[] }> {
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
    return this.request('/api/mobile/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteBatch(id: number): Promise<void> {
    await this.request(`/api/mobile/batches/${id}`, { method: 'DELETE' });
  }

  async getCustomers(): Promise<Customer[]> {
    return this.request<Customer[]>('/api/mobile/customers');
  }

  async createCustomer(payload: { name: string; mobile: string; address: string }): Promise<Customer> {
    return this.request<Customer>('/api/mobile/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getSales(): Promise<SaleItem[]> {
    return this.request<SaleItem[]>('/api/mobile/sales');
  }

  async createSale(payload: {
    customerId: number;
    quantityKg: number;
    pricePerKg: number;
  }): Promise<{ id: number; invoiceNumber: string; totalAmount: number; currentStock: number }> {
    return this.request('/api/mobile/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async paySale(id: number, amount: number, mode: string): Promise<void> {
    await this.request(`/api/mobile/sales/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount, mode }),
    });
  }

  async deleteSale(id: number): Promise<void> {
    await this.request(`/api/mobile/sales/${id}`, { method: 'DELETE' });
  }

  async getSettlements(): Promise<SettlementItem[]> {
    return this.request<SettlementItem[]>('/api/mobile/settlements');
  }

  async previewSettlement(farmerId: number, fromDate: string, toDate: string): Promise<SettlementPreview> {
    const q = new URLSearchParams({
      farmerId: String(farmerId),
      fromDate,
      toDate,
    });
    return this.request<SettlementPreview>(`/api/mobile/settlements/preview?${q.toString()}`);
  }

  async postSettlement(farmerId: number, fromDate: string, toDate: string): Promise<SettlementItem> {
    return this.request<SettlementItem>('/api/mobile/settlements/post', {
      method: 'POST',
      body: JSON.stringify({ farmerId, fromDate, toDate }),
    });
  }

  async paySettlement(id: number, amount: number, mode: string): Promise<void> {
    await this.request(`/api/mobile/settlements/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount, mode }),
    });
  }
}

export const api = new ApiClient();
