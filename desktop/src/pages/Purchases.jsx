import React, { useState, useEffect } from 'react';
import { 
  Truck, Plus, Search, Filter, Calendar, 
  DollarSign, CheckCircle, AlertCircle, X, 
  Trash2, FileText, CreditCard, RotateCcw,
  ArrowUpRight, UserCheck, ShieldCheck,
  Scan, Sparkles, Download, Eye
} from 'lucide-react';
import { api } from '../services/api';
import PurchaseInvoiceScanner from './PurchaseInvoiceScanner';

export default function Purchases() {
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices', 'new_purchase', 'suppliers', 'returns'
  const [invoices, setInvoices] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [purchaseReturns, setPurchaseReturns] = useState([]);
  const [loading, setLoading] = useState(true);

  // Notifications
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New Purchase Invoice State
  const [purchaseForm, setPurchaseForm] = useState({
    supplier_id: '',
    supplier_invoice_no: '',
    invoice_date: new Date().toISOString().split('T')[0],
    paid_amount: 0,
    payment_mode: 'BANK_TRANSFER',
    notes: '',
    items: [
      {
        medicine_id: '',
        batch_no: '',
        expiry_date: '',
        quantity_strips: 10,
        free_strips: 0,
        cost_per_strip: 0,
        mrp_per_strip: 0,
        selling_price_per_strip: 0,
        gst_rate: 12.0,
        discount_percent: 0,
      }
    ]
  });

  // Supplier Payment Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    supplier_id: '',
    amount: 0,
    payment_mode: 'BANK_TRANSFER',
    reference_no: '',
    notes: '',
  });

  // New Supplier Modal
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    gstin: '',
    dl_number: '',
    address: '',
  });

  useEffect(() => {
    loadAll();
  }, [activeTab]);

  const loadAll = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const [invList, suppList, medList, retList] = await Promise.all([
        api.getPurchases(),
        api.getSuppliers(),
        api.getMedicines(),
        api.getPurchaseReturns()
      ]);
      setInvoices(Array.isArray(invList) ? invList : []);
      setSuppliers(Array.isArray(suppList) ? suppList : []);
      setMedicines(Array.isArray(medList) ? medList : []);
      setPurchaseReturns(Array.isArray(retList) ? retList : []);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to load purchase data');
    } finally {
      setLoading(false);
    }
  };

  // Add Item Row in Purchase Invoice
  const addItemRow = () => {
    setPurchaseForm({
      ...purchaseForm,
      items: [
        ...purchaseForm.items,
        {
          medicine_id: '',
          batch_no: '',
          expiry_date: '',
          quantity_strips: 10,
          free_strips: 0,
          cost_per_strip: 0,
          mrp_per_strip: 0,
          selling_price_per_strip: 0,
          gst_rate: 12.0,
          discount_percent: 0,
        }
      ]
    });
  };

  const removeItemRow = (idx) => {
    if (purchaseForm.items.length <= 1) return;
    const updated = purchaseForm.items.filter((_, i) => i !== idx);
    setPurchaseForm({ ...purchaseForm, items: updated });
  };

  const updateItemRow = (idx, updates) => {
    const updated = [...purchaseForm.items];
    updated[idx] = { ...updated[idx], ...updates };
    setPurchaseForm({ ...purchaseForm, items: updated });
  };

  // Calculate Totals for Purchase Form
  const calculateTotals = () => {
    let subtotal = 0;
    let taxTotal = 0;

    purchaseForm.items.forEach(it => {
      const gross = (parseFloat(it.cost_per_strip) || 0) * (parseInt(it.quantity_strips) || 0);
      const disc = (gross * (parseFloat(it.discount_percent) || 0)) / 100;
      const net = gross - disc;
      const tax = (net * (parseFloat(it.gst_rate) || 0)) / 100;
      subtotal += net;
      taxTotal += tax;
    });

    const grandTotal = subtotal + taxTotal;
    return { subtotal, taxTotal, grandTotal };
  };

  const totals = calculateTotals();

  // Handle Save Purchase Invoice
  const handleCreatePurchase = async (e) => {
    e.preventDefault();
    if (!purchaseForm.supplier_id) {
      setErrorMsg('Please select a Supplier.');
      return;
    }

    for (let it of purchaseForm.items) {
      if (!it.medicine_id || !it.batch_no || !it.expiry_date) {
        setErrorMsg('Please fill in Medicine, Batch Number, and Expiry Date for all items.');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');

      const payload = {
        supplier_id: parseInt(purchaseForm.supplier_id),
        supplier_invoice_no: purchaseForm.supplier_invoice_no.trim(),
        invoice_date: purchaseForm.invoice_date,
        paid_amount: parseFloat(purchaseForm.paid_amount) || 0,
        payment_mode: purchaseForm.payment_mode,
        notes: purchaseForm.notes,
        items: purchaseForm.items.map(it => ({
          medicine_id: parseInt(it.medicine_id),
          batch_no: it.batch_no.trim(),
          expiry_date: it.expiry_date,
          quantity_strips: parseInt(it.quantity_strips) || 1,
          free_strips: parseInt(it.free_strips) || 0,
          cost_per_strip: parseFloat(it.cost_per_strip) || 0,
          mrp_per_strip: parseFloat(it.mrp_per_strip) || 0,
          selling_price_per_strip: parseFloat(it.selling_price_per_strip) || 0,
          gst_rate: parseFloat(it.gst_rate) || 0,
          discount_percent: parseFloat(it.discount_percent) || 0,
        }))
      };

      const res = await api.createPurchase(payload);
      setSuccessMsg(`Purchase Invoice #${res.purchase_no} recorded! Inventory batches auto-updated.`);
      setPurchaseForm({
        supplier_id: '',
        supplier_invoice_no: '',
        invoice_date: new Date().toISOString().split('T')[0],
        paid_amount: 0,
        payment_mode: 'BANK_TRANSFER',
        notes: '',
        items: [
          {
            medicine_id: '',
            batch_no: '',
            expiry_date: '',
            quantity_strips: 10,
            free_strips: 0,
            cost_per_strip: 0,
            mrp_per_strip: 0,
            selling_price_per_strip: 0,
            gst_rate: 12.0,
            discount_percent: 0,
          }
        ]
      });
      setActiveTab('invoices');
      loadAll();
    } catch (err) {
      setErrorMsg(err.message || 'Error recording purchase invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Record Supplier Payment
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!paymentForm.supplier_id || paymentForm.amount <= 0) {
      setErrorMsg('Please select supplier and valid payment amount.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await api.recordSupplierPayment({
        supplier_id: parseInt(paymentForm.supplier_id),
        amount: parseFloat(paymentForm.amount),
        payment_mode: paymentForm.payment_mode,
        reference_no: paymentForm.reference_no,
        notes: paymentForm.notes,
      });

      setSuccessMsg(`Payment of ₹${paymentForm.amount} recorded successfully.`);
      setShowPaymentModal(false);
      setPaymentForm({ supplier_id: '', amount: 0, payment_mode: 'BANK_TRANSFER', reference_no: '', notes: '' });
      loadAll();
    } catch (err) {
      setErrorMsg(err.message || 'Error recording payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Create Supplier
  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    if (!supplierForm.name) {
      setErrorMsg('Supplier name is required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await api.createSupplier(supplierForm);
      setSuccessMsg(`Supplier '${supplierForm.name}' added successfully!`);
      setShowSupplierModal(false);
      setSupplierForm({ name: '', contact_person: '', phone: '', email: '', gstin: '', dl_number: '', address: '' });
      loadAll();
    } catch (err) {
      setErrorMsg(err.message || 'Error adding supplier');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
            <Truck className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Purchase Management & Suppliers</h1>
            <p className="text-xs text-slate-500 font-medium">Inward Stock Invoices • Supplier Ledgers • Automatic Inventory Updates</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setActiveTab('scanner')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all ${
              activeTab === 'scanner'
                ? 'bg-emerald-600 text-white shadow-emerald-500/20'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>Auto Scan Invoice (AI OCR)</span>
          </button>

          {activeTab !== 'new_purchase' && (
            <button
              onClick={() => setActiveTab('new_purchase')}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Manual Purchase Inward</span>
            </button>
          )}

          <a
            href={api.exportPurchasesCsvUrl()}
            download="purchases_export.csv"
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 border border-slate-200 transition-all"
            title="Export Purchase Invoices CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold w-fit gap-1">
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'invoices' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Purchase Invoices</span>
        </button>
        <button
          onClick={() => setActiveTab('scanner')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'scanner' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Scan className="w-4 h-4" />
          <span>Auto Invoice Scanner (OCR)</span>
        </button>
        <button
          onClick={() => setActiveTab('new_purchase')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'new_purchase' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Manual Inward Bill</span>
        </button>
        <button
          onClick={() => setActiveTab('suppliers')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'suppliers' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Suppliers & Balances</span>
        </button>
        <button
          onClick={() => setActiveTab('returns')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'returns' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Purchase Returns</span>
        </button>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-800"><X className="w-4 h-4" /></button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-500 hover:text-emerald-800"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* VIEW 0: AUTO INVOICE SCANNER (OCR) */}
      {activeTab === 'scanner' && (
        <PurchaseInvoiceScanner 
          onBack={() => setActiveTab('invoices')} 
          onImportSuccess={(res) => {
            loadAll();
          }} 
        />
      )}

      {/* VIEW 1: PURCHASE INVOICES LIST */}
      {activeTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Purchase No</th>
                  <th className="py-3 px-3">Supplier Inv #</th>
                  <th className="py-3 px-3">Supplier Name</th>
                  <th className="py-3 px-3">Invoice Date</th>
                  <th className="py-3 px-3 text-right">Grand Total (₹)</th>
                  <th className="py-3 px-3 text-right">Paid (₹)</th>
                  <th className="py-3 px-3 text-right">Balance (₹)</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Invoice Doc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="text-center py-10 text-slate-400">No purchase invoices found.</td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{inv.purchase_no}</td>
                      <td className="py-3 px-3 font-mono text-slate-700">{inv.supplier_invoice_no || 'N/A'}</td>
                      <td className="py-3 px-3 font-semibold text-slate-900">{inv.supplier_name}</td>
                      <td className="py-3 px-3 text-slate-500">{inv.invoice_date}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                        ₹{Number(inv.total_amount ?? inv.grand_total ?? 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600 font-semibold">
                        ₹{Number(inv.paid_amount ?? 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-rose-600 font-semibold">
                        ₹{Number(inv.balance_due ?? 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          inv.payment_status === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.payment_status === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {inv.payment_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {inv.invoice_file_path ? (
                          <a
                            href={api.getInvoiceFileUrl(inv.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium text-[11px]"
                            title="Download/View Original Uploaded Invoice"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </a>
                        ) : (
                          <span className="text-slate-300 text-[10px]">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: NEW PURCHASE INWARD BILL FORM */}
      {activeTab === 'new_purchase' && (
        <form onSubmit={handleCreatePurchase} className="space-y-6">
          {/* Header Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900">Supplier & Invoice Header</h3>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Select Supplier *</label>
                <select
                  value={purchaseForm.supplier_id}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier_id: e.target.value })}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                >
                  <option value="">-- Choose Supplier --</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name} (Due: ₹{s.balance_due.toFixed(2)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Supplier Bill / Invoice #</label>
                <input
                  type="text"
                  placeholder="e.g. INV-98124"
                  value={purchaseForm.supplier_invoice_no}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, supplier_invoice_no: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Invoice Date</label>
                <input
                  type="date"
                  value={purchaseForm.invoice_date}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, invoice_date: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Payment Method</label>
                <select
                  value={purchaseForm.payment_mode}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, payment_mode: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 outline-none focus:border-blue-500"
                >
                  <option value="BANK_TRANSFER">Bank NEFT/RTGS</option>
                  <option value="UPI">UPI</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                  <option value="CREDIT">Credit (Pay Later)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Dynamic Medicine Items Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex justify-between items-center">
              <span className="font-extrabold text-sm text-slate-900">Medicines & Inward Batches ({purchaseForm.items.length})</span>
              <button
                type="button"
                onClick={addItemRow}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item Row</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3">Medicine *</th>
                    <th className="py-3 px-2">Batch # *</th>
                    <th className="py-3 px-2">Expiry *</th>
                    <th className="py-3 px-2 text-center">Strips</th>
                    <th className="py-3 px-2 text-center">Free</th>
                    <th className="py-3 px-2 text-right">Cost (₹)</th>
                    <th className="py-3 px-2 text-right">MRP (₹)</th>
                    <th className="py-3 px-2 text-right">Sale (₹)</th>
                    <th className="py-3 px-2 text-right">GST %</th>
                    <th className="py-3 px-2 text-right">Disc %</th>
                    <th className="py-3 px-3 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseForm.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3">
                        <select
                          value={it.medicine_id}
                          onChange={(e) => updateItemRow(idx, { medicine_id: e.target.value })}
                          required
                          className="w-44 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-medium"
                        >
                          <option value="">-- Medicine --</option>
                          {medicines.map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          required
                          placeholder="Batch"
                          value={it.batch_no}
                          onChange={(e) => updateItemRow(idx, { batch_no: e.target.value })}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono font-semibold"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="date"
                          required
                          value={it.expiry_date}
                          onChange={(e) => updateItemRow(idx, { expiry_date: e.target.value })}
                          className="w-28 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min="1"
                          value={it.quantity_strips}
                          onChange={(e) => updateItemRow(idx, { quantity_strips: e.target.value })}
                          className="w-14 text-center bg-slate-50 border border-slate-200 rounded-lg py-1 text-xs font-bold"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min="0"
                          value={it.free_strips}
                          onChange={(e) => updateItemRow(idx, { free_strips: e.target.value })}
                          className="w-12 text-center bg-slate-50 border border-slate-200 rounded-lg py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.cost_per_strip}
                          onChange={(e) => updateItemRow(idx, { cost_per_strip: e.target.value })}
                          className="w-20 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-mono"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.mrp_per_strip}
                          onChange={(e) => updateItemRow(idx, { mrp_per_strip: e.target.value })}
                          className="w-20 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-mono"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.selling_price_per_strip}
                          onChange={(e) => updateItemRow(idx, { selling_price_per_strip: e.target.value })}
                          className="w-20 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-mono font-bold text-emerald-700"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          step="0.1"
                          value={it.gst_rate}
                          onChange={(e) => updateItemRow(idx, { gst_rate: e.target.value })}
                          className="w-14 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1 text-xs font-mono"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <input
                          type="number"
                          step="0.1"
                          value={it.discount_percent}
                          onChange={(e) => updateItemRow(idx, { discount_percent: e.target.value })}
                          className="w-14 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1 text-xs font-mono"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals & Submit Footer */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex items-center space-x-6 text-xs">
              <div>
                <span className="text-slate-500 block">Subtotal:</span>
                <span className="font-mono font-bold text-slate-800 text-sm">₹{totals.subtotal.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">GST Tax:</span>
                <span className="font-mono font-bold text-slate-800 text-sm">₹{totals.taxTotal.toFixed(2)}</span>
              </div>
              <div className="border-l border-slate-200 pl-6">
                <span className="text-slate-500 block">Invoice Grand Total:</span>
                <span className="font-mono font-black text-blue-700 text-xl">₹{totals.grandTotal.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Amount Paid Now (₹):</span>
                <input
                  type="number"
                  step="0.01"
                  value={purchaseForm.paid_amount}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, paid_amount: e.target.value })}
                  className="w-28 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                type="button"
                onClick={() => setActiveTab('invoices')}
                className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20"
              >
                Save Purchase & Inward Stock
              </button>
            </div>
          </div>
        </form>
      )}

      {/* VIEW 3: SUPPLIERS & OUTSTANDING BALANCES */}
      {activeTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-slate-900 text-base">Registered Pharmaceutical Suppliers</h3>
            <div className="flex space-x-2">
              <button
                onClick={() => setShowPaymentModal(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm"
              >
                <CreditCard className="w-4 h-4" />
                <span>Record Payment</span>
              </button>
              <button
                onClick={() => setShowSupplierModal(true)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Supplier</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Supplier Name</th>
                    <th className="py-3 px-3">Contact Person</th>
                    <th className="py-3 px-3">Phone</th>
                    <th className="py-3 px-3">GSTIN / DL #</th>
                    <th className="py-3 px-3 text-right">Total Purchased (₹)</th>
                    <th className="py-3 px-4 text-right">Balance Due (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{s.name}</td>
                      <td className="py-3 px-3 text-slate-600">{s.contact_person || 'N/A'}</td>
                      <td className="py-3 px-3 text-slate-600">{s.phone || 'N/A'}</td>
                      <td className="py-3 px-3 font-mono text-slate-500">{s.gstin || s.dl_number || 'N/A'}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                        ₹{Number(s.total_purchases ?? s.total_purchased ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                        ₹{Number(s.balance_due ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: PURCHASE RETURNS */}
      {activeTab === 'returns' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
          <h3 className="font-black text-base text-slate-900">Purchase Returns to Suppliers (Credit Notes)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Return Memo #</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Supplier</th>
                  <th className="py-3 px-3">Reason</th>
                  <th className="py-3 px-3 text-right">Items Count</th>
                  <th className="py-3 px-4 text-right">Credit Value (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {purchaseReturns.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="text-center py-10 text-slate-400">No purchase returns recorded.</td>
                  </tr>
                ) : (
                  purchaseReturns.map(r => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{r.return_no}</td>
                      <td className="py-3 px-3 text-slate-500">
                        {r.return_date || r.created_at ? new Date(r.return_date || r.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">{r.supplier_name}</td>
                      <td className="py-3 px-3 text-slate-600">{r.reason}</td>
                      <td className="py-3 px-3 text-right font-mono">{r.items?.length || 0}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        ₹{Number(r.total_refund_amount ?? r.total_amount ?? 0).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: RECORD SUPPLIER PAYMENT */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Record Supplier Payment</h3>
              <button onClick={() => setShowPaymentModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Select Supplier *</label>
                <select
                  value={paymentForm.supplier_id}
                  onChange={(e) => setPaymentForm({ ...paymentForm, supplier_id: e.target.value })}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                >
                  <option value="">-- Choose Supplier --</option>
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name} (Due: ₹{s.balance_due.toFixed(2)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Amount Paid (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Payment Mode</label>
                  <select
                    value={paymentForm.payment_mode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_mode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Ref / UTR #</label>
                  <input
                    type="text"
                    placeholder="UTR-88219"
                    value={paymentForm.reference_no}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-md shadow-emerald-500/20"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD SUPPLIER */}
      {showSupplierModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Add New Supplier</h3>
              <button onClick={() => setShowSupplierModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Company / Agency Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex Pharma Distributors"
                  value={supplierForm.name}
                  onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={supplierForm.contact_person}
                    onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">GSTIN</label>
                  <input
                    type="text"
                    placeholder="27AABCP1234F1Z8"
                    value={supplierForm.gstin}
                    onChange={(e) => setSupplierForm({ ...supplierForm, gstin: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Drug License (DL) #</label>
                  <input
                    type="text"
                    placeholder="20B/21B-DL-..."
                    value={supplierForm.dl_number}
                    onChange={(e) => setSupplierForm({ ...supplierForm, dl_number: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Address / City</label>
                <input
                  type="text"
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowSupplierModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-500/20"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
