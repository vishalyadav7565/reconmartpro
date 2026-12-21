const API_BASE = window.SERVER_URL || 'http://localhost:8000/api';

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    ...(options.headers || {}),
  };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
      let errDetail = 'Request failed';
      try {
        const errJson = await res.json();
        errDetail = errJson.detail || JSON.stringify(errJson);
      } catch (e) {
        errDetail = `HTTP ${res.status}: ${res.statusText}`;
      }
      throw new Error(errDetail);
    }
    return await res.json();
  } catch (err) {
    console.error(`API Error on ${endpoint}:`, err);
    throw err;
  }
}

export const api = {
  // Auth, Store Registration & Single-Device Session Management
  getStoreProfile: () => request('/auth/store'),
  registerStore: (data) => request('/auth/register-store', { method: 'POST', body: JSON.stringify(data) }),
  updateStoreProfile: (data) => request('/auth/store', { method: 'PUT', body: JSON.stringify(data) }),
  login: (credentials) => request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  logout: (data) => request('/auth/logout', { method: 'POST', body: JSON.stringify(data) }),
  checkSession: (token, deviceId) => request(`/auth/session?token=${encodeURIComponent(token)}&device_id=${encodeURIComponent(deviceId)}`),
  forceLogoutUser: (id) => request(`/auth/users/${id}/force-logout`, { method: 'POST' }),
  getUsers: () => request('/auth/users'),
  createUser: (data) => request('/auth/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id, data) => request(`/auth/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getAuditLogs: (limit = 100) => request(`/auth/audit-logs?limit=${limit}`),

  // Medicines & Batches
  getAllBatches: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/medicines/batches/all${query ? `?${query}` : ''}`);
  },
  getMedicines: (params = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category) query.append('category', params.category);
    if (params.schedule_type) query.append('schedule_type', params.schedule_type);
    if (params.low_stock_only) query.append('low_stock_only', 'true');
    const qStr = query.toString() ? `?${query.toString()}` : '';
    return request(`/medicines${qStr}`);
  },
  getMedicineByBarcode: (barcode) => request(`/medicines/barcode/${encodeURIComponent(barcode)}`),
  createMedicine: (data) => request('/medicines', { method: 'POST', body: JSON.stringify(data) }),
  updateMedicine: (id, data) => request(`/medicines/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  addBatch: (medId, batchData) => request(`/medicines/${medId}/batches`, { method: 'POST', body: JSON.stringify(batchData) }),
  updateBatchStock: (batchId, data) => request(`/medicines/batches/${batchId}`, { method: 'PUT', body: JSON.stringify(data) }),

  // Purchases & Suppliers
  getSuppliers: () => request('/purchases/suppliers'),
  createSupplier: (data) => request('/purchases/suppliers', { method: 'POST', body: JSON.stringify(data) }),
  createPurchase: (data) => request('/purchases/invoices', { method: 'POST', body: JSON.stringify(data) }),
  getPurchases: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/purchases/invoices${query ? `?${query}` : ''}`);
  },
  recordSupplierPayment: (data) => request('/purchases/payments', { method: 'POST', body: JSON.stringify(data) }),
  createPurchaseReturn: (data) => request('/purchases/returns', { method: 'POST', body: JSON.stringify(data) }),
  getPurchaseReturns: () => request('/purchases/returns'),
  scanPurchaseInvoice: (formData) => request('/purchases/scan-invoice', { method: 'POST', body: formData }),
  importVerifiedInvoice: (data) => request('/purchases/import-verified', { method: 'POST', body: JSON.stringify(data) }),
  exportPurchasesCsvUrl: () => `${API_BASE}/purchases/export-csv`,
  getInvoiceFileUrl: (id) => `${API_BASE}/purchases/invoices/${id}/download-invoice-file`,

  // Sales & POS
  getCustomers: (search) => request(`/sales/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  createCustomer: (data) => request('/sales/customers', { method: 'POST', body: JSON.stringify(data) }),
  getDoctors: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/doctors${query ? `?${query}` : ''}`);
  },
  getDoctorActivityReport: () => request('/doctors/report'),
  createDoctor: (data) => request('/doctors', { method: 'POST', body: JSON.stringify(data) }),
  updateDoctor: (id, data) => request(`/doctors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deactivateDoctor: (id) => request(`/doctors/${id}`, { method: 'DELETE' }),
  checkout: (checkoutData) => request('/sales/checkout', { method: 'POST', body: JSON.stringify(checkoutData) }),
  getInvoices: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/sales/invoices${query ? `?${query}` : ''}`);
  },
  getInvoice: (id) => request(`/sales/invoices/${id}`),
  getReceiptUrl: (id) => `${API_BASE}/sales/invoices/${id}/receipt`,
  getA4InvoiceUrl: (id) => `${API_BASE}/sales/invoices/${id}/a4`,

  // Sales Returns
  createSalesReturn: (data) => request('/sales-returns', { method: 'POST', body: JSON.stringify(data) }),
  getSalesReturns: () => request('/sales-returns'),

  // Inventory, Alerts, Valuation & Audits
  getLowStock: () => request('/inventory/low-stock'),
  getExpiringSoon: (days = 90) => request(`/inventory/expiring-soon?days=${days}`),
  getInventoryValuation: () => request('/inventory/valuation'),
  adjustStock: (data) => request('/inventory/adjust', { method: 'POST', body: JSON.stringify(data) }),
  transferStock: (data) => request('/inventory/transfer', { method: 'POST', body: JSON.stringify(data) }),
  getAudits: () => request('/inventory/audits'),

  // Expenses
  getExpenses: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/expenses${query ? `?${query}` : ''}`);
  },
  createExpense: (data) => request('/expenses', { method: 'POST', body: JSON.stringify(data) }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  getExpenseSummary: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/expenses/summary${query ? `?${query}` : ''}`);
  },

  // Profit and Loss & Financial Reports
  getDashboard: () => request('/reports/dashboard'),
  getPnL: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/reports/pnl${query ? `?${query}` : ''}`);
  },
  exportPnLCsvUrl: (start, end) => `${API_BASE}/reports/pnl/export-csv?start_date=${start || ''}&end_date=${end || ''}`,
  getScheduleRegister: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/reports/schedule-register${query ? `?${query}` : ''}`);
  },
  getGstSummary: () => request('/reports/gst-summary'),

  // Backup & Restore
  createBackup: () => request('/backup/create', { method: 'POST' }),
  getBackups: () => request('/backup/list'),
  restoreBackup: (filename) => request('/backup/restore', { method: 'POST', body: JSON.stringify({ backup_filename: filename }) }),
  getBackupDownloadUrl: (filename) => `${API_BASE}/backup/download/${filename}`,

  // System & Wi-Fi Discovery
  getNetworkInfo: () => request('/system/network-info'),
  ping: () => request('/system/ping'),
  getSyncStatus: () => request('/sync/status'),
  getConnectedDevices: () => request('/sync/devices'),
};
