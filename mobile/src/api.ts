import {
  CollectionSlip,
  Customer,
  DashboardStats,
  Farmer,
  ProductionBatch,
  SaleItem,
  SettlementItem,
  SettlementPreview,
} from './types';

const SERVER_URL_KEY = 'khoya_server_url';

function detectDefaultServerUrl(): string {
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved) return saved;
  // If hosted inside ASP.NET Core (e.g. localhost:5000 or Render), use same origin
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && window.location.port !== '5173') {
    return window.location.origin;
  }
  return 'http://localhost:5000';
}

class ApiClient {
  public serverUrl: string = detectDefaultServerUrl();
  public isOnline = false;

  setServerUrl(url: string) {
    let clean = url.trim().replace(/\/+$/, '');
    if (clean && !clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'http://' + clean;
    }
    this.serverUrl = clean || 'http://localhost:5000';
    localStorage.setItem(SERVER_URL_KEY, this.serverUrl);
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.serverUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      ...init,
    });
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

  async getCustomers(): Promise<Customer[]> {
    return this.request<Customer[]>('/api/mobile/customers');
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
