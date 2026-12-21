import React, { useState, useEffect, useRef } from 'react';
import { 
  Barcode, Search, Plus, Trash2, ShoppingCart, Printer, 
  User, CheckCircle, AlertCircle, ShieldAlert, CreditCard,
  Percent, ArrowRight, X, FileText, RotateCcw, History,
  Calendar, Layers, Check, RefreshCw
} from 'lucide-react';
import { api } from '../services/api';

export default function PosBilling({ onSaleComplete }) {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // Cart state
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [doctorId, setDoctorId] = useState(null);
  const [doctorRegNo, setDoctorRegNo] = useState('');
  const [doctorSuggestions, setDoctorSuggestions] = useState([]);
  const [showDoctorSuggestions, setShowDoctorSuggestions] = useState(false);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [billDiscountType, setBillDiscountType] = useState('FIXED');
  const [billDiscountValue, setBillDiscountValue] = useState(0);

  // Modals & Panels
  const [completedInvoice, setCompletedInvoice] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState('billing'); // 'billing', 'history', 'returns'

  // Invoice History & Returns state
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [returnInvoiceNo, setReturnInvoiceNo] = useState('');
  const [returnInvoiceData, setReturnInvoiceData] = useState(null);
  const [returnItems, setReturnItems] = useState({});
  const [returnReason, setReturnReason] = useState('Customer returned unused sealed strips');
  const [returnSuccessMsg, setReturnSuccessMsg] = useState('');

  const barcodeRef = useRef(null);
  const checkoutRef = useRef(null);

  useEffect(() => {
    barcodeRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        checkoutRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      loadRecentInvoices();
    }
  }, [activeTab]);

  const loadRecentInvoices = async () => {
    try {
      const data = await api.getInvoices({ limit: 30 });
      setRecentInvoices(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Error loading recent invoices');
    }
  };

  useEffect(() => {
    if (!showDoctorSuggestions) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const data = await api.getDoctors({ search: doctorName.trim() });
        if (active) setDoctorSuggestions(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Could not search doctors.');
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [doctorName, showDoctorSuggestions]);

  const selectDoctor = (doctor) => {
    setDoctorId(doctor.id);
    setDoctorName(doctor.name);
    setDoctorRegNo(doctor.reg_no || '');
    setShowDoctorSuggestions(false);
    setDoctorSuggestions([]);
  };

  // Barcode Scan submission
  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;

    setErrorMsg('');
    try {
      const med = await api.getMedicineByBarcode(code);
      addItemToCart(med);
      setBarcodeInput('');
    } catch (err) {
      setErrorMsg(`Barcode "${code}" not found in inventory. Try searching by medicine name.`);
    }
  };

  // Medicine Search
  useEffect(() => {
    const delayDebounce = setTimeout(async () => {
      if (searchTerm.trim().length >= 2) {
        setIsSearching(true);
        try {
          const results = await api.getMedicines({ search: searchTerm.trim() });
          setSearchResults(results);
        } catch (err) {
          console.error(err);
        } finally {
          setIsSearching(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 200);
    return () => clearTimeout(delayDebounce);
  }, [searchTerm]);

  const addItemToCart = (med) => {
    setErrorMsg('');
    if (!med.batches || med.batches.length === 0) {
      setErrorMsg(`"${med.name}" has no registered stock batches!`);
      return;
    }

    // Filter unexpired batches with stock
    const validBatches = med.batches.filter(b => !b.is_expired && b.total_loose_units > 0);
    if (validBatches.length === 0) {
      setErrorMsg(`Safety Alert: "${med.name}" is out of stock or all batches are EXPIRED! Expired batches cannot be dispensed.`);
      return;
    }

    // FEFO: earliest expiry first
    const defaultBatch = validBatches[0];
    if (!(Number(defaultBatch.mrp_per_strip) > 0)) {
      setErrorMsg(`Printed MRP is missing for batch ${defaultBatch.batch_no}. Update the batch before billing.`);
      return;
    }

    const existingIndex = cart.findIndex(
      it => it.medicine_id === med.id && it.batch_id === defaultBatch.id && it.unit_type === 'STRIP'
    );

    if (existingIndex > -1) {
      const updated = [...cart];
      updated[existingIndex].quantity += 1;
      setCart(updated);
    } else {
      setCart([
        ...cart,
        {
          medicine_id: med.id,
          name: med.name,
          generic_name: med.generic_name,
          schedule_type: med.schedule_type,
          dosage_form: med.dosage_form,
          units_per_strip: med.units_per_strip || 10,
          batch_id: defaultBatch.id,
          batch_no: defaultBatch.batch_no,
          expiry_date: defaultBatch.expiry_date,
          unit_type: 'STRIP',
          quantity: 1,
          sale_rate_per_strip: defaultBatch.sale_rate_per_strip,
          purchase_rate_per_strip: defaultBatch.purchase_rate_per_strip,
          mrp_per_strip: defaultBatch.mrp_per_strip,
          gst_rate: med.gst_rate,
          discount_type: med.default_discount_type || 'PERCENT',
          discount_value: Number(med.default_discount_value) || 0,
          available_batches: med.batches,
        }
      ]);
    }

    setSearchTerm('');
    setSearchResults([]);
    barcodeRef.current?.focus();
  };

  const updateCartItem = (index, updates) => {
    const updated = [...cart];
    // If switching batch, verify it is not expired
    if (updates.batch_id) {
      const selectedBatch = updated[index].available_batches.find(b => b.id === Number(updates.batch_id));
      if (selectedBatch) {
        if (selectedBatch.is_expired) {
          setErrorMsg(`Safety Violation: Batch ${selectedBatch.batch_no} is EXPIRED (${selectedBatch.expiry_date}) and cannot be selected.`);
          return;
        }
        if (!(Number(selectedBatch.mrp_per_strip) > 0)) {
          setErrorMsg(`Printed MRP is missing for batch ${selectedBatch.batch_no}. Update the batch before billing.`);
          return;
        }
        updates.batch_no = selectedBatch.batch_no;
        updates.expiry_date = selectedBatch.expiry_date;
        updates.sale_rate_per_strip = selectedBatch.sale_rate_per_strip;
        updates.purchase_rate_per_strip = selectedBatch.purchase_rate_per_strip;
        updates.mrp_per_strip = selectedBatch.mrp_per_strip;
      }
    }
    updated[index] = { ...updated[index], ...updates };
    setCart(updated);
  };

  const removeCartItem = (index) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  // Price & Tax calculations
  const calculateItemUnitPrice = (item) => {
    const listedPrice = item.unit_type === 'STRIP'
      ? item.sale_rate_per_strip
      : Math.round((item.sale_rate_per_strip / item.units_per_strip) * 100) / 100;
    const mrpUnitPrice = item.unit_type === 'STRIP'
      ? Number(item.mrp_per_strip) || 0
      : (Number(item.mrp_per_strip) || 0) / (Number(item.units_per_strip) || 10);
    return mrpUnitPrice > 0 ? Math.min(listedPrice, mrpUnitPrice) : listedPrice;
  };

  const calculateItemTotal = (item) => {
    const unitPrice = calculateItemUnitPrice(item);
    const raw = unitPrice * item.quantity;
    const discountValue = Number(item.discount_value) || 0;
    const discount = item.discount_type === 'FIXED'
      ? discountValue
      : (raw * discountValue) / 100;
    return Math.max(0, raw - discount);
  };

  const subtotal = cart.reduce((acc, item) => acc + calculateItemTotal(item), 0);
  const enteredBillDiscount = parseFloat(billDiscountValue) || 0;
  const overallDiscount = billDiscountType === 'PERCENT'
    ? (subtotal * Math.min(100, enteredBillDiscount)) / 100
    : enteredBillDiscount;
  const appliedDiscount = Math.min(overallDiscount, subtotal);
  const grandTotal = Math.max(0, subtotal - appliedDiscount);
  const isBelowCost = (item) => {
    const gstRate = Number(item.gst_rate) || 0;
    const netLineRevenue = calculateItemTotal(item) / (1 + gstRate / 100);
    const netRevenueAfterBillDiscount = subtotal > 0
      ? netLineRevenue * (grandTotal / subtotal)
      : 0;
    const purchaseRate = Number(item.purchase_rate_per_strip) || 0;
    const costPerUnit = item.unit_type === 'STRIP'
      ? purchaseRate
      : purchaseRate / (Number(item.units_per_strip) || 10);
    return netRevenueAfterBillDiscount + 0.005 < costPerUnit * item.quantity;
  };

  const hasScheduleDrugs = cart.some(
    it => it.schedule_type === 'SCHEDULE_H' || it.schedule_type === 'SCHEDULE_H1'
  );

  // Checkout handler
  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setErrorMsg('');

    if (hasScheduleDrugs && (!doctorName.trim() || !doctorRegNo.trim())) {
      setErrorMsg('Mandatory Drug Compliance: Cart contains Schedule H/H1 drugs. Prescribing Doctor Name & Council Reg. # are strictly required!');
      return;
    }
    try {
      setIsProcessing(true);
      const payload = {
        customer_name: customerName.trim() || 'Walk-in Customer',
        customer_phone: customerPhone.trim(),
        doctor_id: doctorId,
        doctor_name: doctorName.trim(),
        doctor_reg_no: doctorRegNo.trim(),
        payment_mode: paymentMode,
        discount_type: billDiscountType,
        discount_value: enteredBillDiscount,
        discount_amount: 0,
        items: cart.map(it => ({
          medicine_id: it.medicine_id,
          batch_id: it.batch_id,
          unit_type: it.unit_type,
          quantity: it.quantity,
          discount_type: it.discount_type,
          discount_value: Number(it.discount_value) || 0,
          discount_percent: it.discount_type === 'PERCENT' ? Number(it.discount_value) || 0 : 0,
        }))
      };

      const invoice = await api.checkout(payload);
      setCompletedInvoice(invoice);
      setShowReceipt(true);
      onSaleComplete?.();

      // Reset cart
      setCart([]);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      setDoctorName('');
      setDoctorId(null);
      setDoctorRegNo('');
      setDoctorSuggestions([]);
      setShowDoctorSuggestions(false);
      setBillDiscountType('FIXED');
      setBillDiscountValue(0);
      setPaymentMode('CASH');
    } catch (err) {
      setErrorMsg(err.message || 'Error completing checkout');
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    checkoutRef.current = () => {
      if (cart.length > 0 && !isProcessing && activeTab === 'billing') {
        handleCheckout();
      }
    };
  });

  // Sales Return logic
  const handleSearchReturnInvoice = async (e) => {
    e.preventDefault();
    if (!returnInvoiceNo.trim()) return;
    setReturnSuccessMsg('');
    setErrorMsg('');
    try {
      const invoices = await api.getInvoices({ customer_search: returnInvoiceNo.trim() });
      if (invoices.length > 0) {
        const inv = invoices[0];
        setReturnInvoiceData(inv);
        // Initialize return items map
        const initItems = {};
        inv.items.forEach(it => {
          initItems[it.id] = {
            item_id: it.id,
            medicine_id: it.medicine_id,
            medicine_name: it.medicine_name,
            batch_id: it.batch_id,
            batch_no: it.batch_no,
            unit_type: it.unit_type,
            sold_qty: it.quantity,
            return_qty: 0,
            unit_price: it.unit_price,
          };
        });
        setReturnItems(initItems);
      } else {
        setErrorMsg(`Invoice #${returnInvoiceNo} not found.`);
        setReturnInvoiceData(null);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error searching invoice');
    }
  };

  const handleProcessReturn = async () => {
    if (!returnInvoiceData) return;
    setErrorMsg('');
    setReturnSuccessMsg('');

    const itemsToReturn = Object.values(returnItems).filter(it => it.return_qty > 0);
    if (itemsToReturn.length === 0) {
      setErrorMsg('Please specify at least 1 item and quantity to return.');
      return;
    }

    try {
      setIsProcessing(true);
      const payload = {
        invoice_id: returnInvoiceData.id,
        reason: returnReason,
        items: itemsToReturn.map(it => ({
          medicine_id: it.medicine_id,
          batch_id: it.batch_id,
          unit_type: it.unit_type,
          quantity: it.return_qty,
          unit_refund_price: Number(it.unit_price || 0),
        }))
      };

      const res = await api.createSalesReturn(payload);
      const refundedAmt = Number(res.total_refund_amount ?? res.refund_amount ?? 0);
      setReturnSuccessMsg(`Success! Sales Return memo #${res.return_no} processed. ₹${refundedAmt.toFixed(2)} refunded. Inventory batches restocked.`);
      setReturnInvoiceData(null);
      setReturnInvoiceNo('');
      setReturnItems({});
    } catch (err) {
      setErrorMsg(err.message || 'Error processing sales return');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Top Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
              <ShoppingCart className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Pharmacy POS Billing Counter</h1>
              <p className="text-xs text-slate-500 font-medium">Fast FEFO Dispensing • Barcode Ready • GST & Drug Compliance</p>
            </div>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
          <button
            onClick={() => setActiveTab('billing')}
            className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
              activeTab === 'billing'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Counter (F2)</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
              activeTab === 'history'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Invoice History</span>
          </button>
          <button
            onClick={() => setActiveTab('returns')}
            className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
              activeTab === 'returns'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Sales Return</span>
          </button>
        </div>
      </div>

      {/* Global Alert / Error banner */}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {returnSuccessMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <div className="flex items-center space-x-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{returnSuccessMsg}</span>
          </div>
          <button onClick={() => setReturnSuccessMsg('')} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: ACTIVE POS BILLING COUNTER */}
      {activeTab === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Barcode, Search, Cart Table */}
          <div className="lg:col-span-2 space-y-4">
            {/* Search and Barcode Input Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Barcode Scanner Input */}
              <form onSubmit={handleBarcodeSubmit} className="relative">
                <Barcode className="w-5 h-5 text-blue-600 absolute left-3 top-3" />
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan barcode or press F2..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all placeholder:text-slate-400"
                />
              </form>

              {/* Medicine Name or Generic Auto-Suggest */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search medicine or salt name..."
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none transition-all placeholder:text-slate-400"
                />

                {/* Dropdown Suggestions */}
                {searchResults.length > 0 && (
                  <div className="absolute top-12 left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {searchResults.map((m) => {
                      const totalStock = m.total_loose_units;
                      const hasStock = totalStock > 0;
                      return (
                        <div
                          key={m.id}
                          onClick={() => addItemToCart(m)}
                          className={`p-3 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                            hasStock ? 'hover:bg-blue-50' : 'bg-slate-50/70 opacity-60 cursor-not-allowed'
                          }`}
                        >
                          <div>
                            <div className="font-bold text-slate-900 flex items-center space-x-2">
                              <span>{m.name}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                {m.dosage_form}
                              </span>
                              {m.schedule_type !== 'GENERAL' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800">
                                  {m.schedule_type}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">{m.generic_name} • Rack: {m.rack_location || 'N/A'}</div>
                          </div>
                          <div className="text-right">
                            <div className={`font-bold ${hasStock ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {hasStock ? `${totalStock} units in stock` : 'Out of Stock'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {m.batches?.length || 0} batches registered
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Cart Items Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[420px]">
              <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex justify-between items-center">
                <div className="flex items-center space-x-2">
                  <span className="font-extrabold text-sm text-slate-900">Current Cart Items</span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                    {cart.length}
                  </span>
                </div>
                {cart.length > 0 && (
                  <button
                    onClick={() => setCart([])}
                    className="text-xs text-rose-600 hover:text-rose-800 font-semibold flex items-center space-x-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Cart</span>
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-slate-400">
                  <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-3 text-slate-400">
                    <ShoppingCart className="w-8 h-8 stroke-1" />
                  </div>
                  <h4 className="font-bold text-slate-700 text-sm">Counter Cart is Empty</h4>
                  <p className="text-xs text-slate-400 max-w-xs mt-1">
                    Scan a product barcode or use medicine search to immediately add items to cart.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Item & Formula</th>
                        <th className="py-3 px-3">Batch & Expiry</th>
                        <th className="py-3 px-3">Unit</th>
                        <th className="py-3 px-3 text-center">Qty</th>
                        <th className="py-3 px-3 text-right">Rate (₹)</th>
                        <th className="py-3 px-3 text-right">Discount</th>
                        <th className="py-3 px-4 text-right">Total (₹)</th>
                        <th className="py-3 px-3 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {cart.map((item, idx) => {
                        const isSchedule = item.schedule_type === 'SCHEDULE_H' || item.schedule_type === 'SCHEDULE_H1';
                        const itemPrice = calculateItemUnitPrice(item);
                        const lineTotal = calculateItemTotal(item);

                        return (
                          <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                            {/* Name & Generic */}
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900">{item.name}</div>
                              <div className="text-[11px] text-slate-400 flex items-center space-x-1.5 mt-0.5">
                                <span>{item.generic_name}</span>
                                {isSchedule && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700">
                                    Rx Required
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Batch Selection (FEFO Selector) */}
                            <td className="py-3 px-3">
                              <select
                                value={item.batch_id}
                                onChange={(e) => updateCartItem(idx, { batch_id: Number(e.target.value) })}
                                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                              >
                                {item.available_batches.map(b => (
                                  <option key={b.id} value={b.id} disabled={b.is_expired}>
                                    {b.batch_no} (Exp: {b.expiry_date}) {b.is_expired ? '— EXPIRED' : `[${b.quantity_strips}s/${b.quantity_loose_units}u]`}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Unit Type: Strip vs Loose */}
                            <td className="py-3 px-3">
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-bold">
                                <button
                                  type="button"
                                  onClick={() => updateCartItem(idx, { unit_type: 'STRIP' })}
                                  className={`px-2 py-0.5 rounded-md transition-all ${
                                    item.unit_type === 'STRIP'
                                      ? 'bg-white text-blue-700 shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Strip
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateCartItem(idx, { unit_type: 'LOOSE' })}
                                  className={`px-2 py-0.5 rounded-md transition-all ${
                                    item.unit_type === 'LOOSE'
                                      ? 'bg-white text-blue-700 shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Loose ({item.units_per_strip})
                                </button>
                              </div>
                            </td>

                            {/* Quantity Input */}
                            <td className="py-3 px-3 text-center">
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={(e) => updateCartItem(idx, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                                className="w-16 text-center bg-slate-50 border border-slate-200 rounded-lg py-1 text-xs font-bold text-slate-900 outline-none focus:border-blue-500"
                              />
                            </td>

                            {/* Rate */}
                            <td className="py-3 px-3 text-right font-mono font-semibold text-slate-800">
                              ₹{itemPrice.toFixed(2)}
                            </td>

                            {/* Per-line fixed or percentage discount */}
                            <td className="py-2 px-3 text-right">
                              <select
                                value={item.discount_type}
                                onChange={(e) => updateCartItem(idx, {
                                  discount_type: e.target.value,
                                  discount_value: e.target.value === 'PERCENT'
                                    ? Math.min(100, Number(item.discount_value) || 0)
                                    : item.discount_value,
                                })}
                                className="mb-1 w-20 bg-slate-50 border border-slate-200 rounded-lg py-1 px-1 text-[10px] text-slate-800 outline-none focus:border-blue-500"
                              >
                                <option value="PERCENT">Percent</option>
                                <option value="FIXED">Fixed ₹</option>
                              </select>
                              <input
                                type="number"
                                min="0"
                                max={item.discount_type === 'PERCENT' ? '100' : undefined}
                                step="0.01"
                                value={item.discount_value}
                                onChange={(e) => updateCartItem(idx, {
                                  discount_value: Math.max(0, parseFloat(e.target.value) || 0),
                                })}
                                className="w-14 text-right bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-mono text-slate-800 outline-none focus:border-blue-500"
                              />
                            </td>

                            {/* Line Total */}
                            <td className="py-3 px-4 text-right">
                              <div className="font-mono font-bold text-blue-700">₹{lineTotal.toFixed(2)}</div>
                              {isBelowCost(item) && (
                                <div className="mt-1 text-[9px] font-bold text-rose-600">Below purchase cost</div>
                              )}
                            </td>

                            {/* Remove button */}
                            <td className="py-3 px-3 text-center">
                              <button
                                onClick={() => removeCartItem(idx)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Col: Customer, Doctor Info & Bill Checkout Summary */}
          <div className="space-y-4">
            {/* Customer & Doctor Form Card */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center space-x-2">
                <User className="w-4 h-4 text-blue-600" />
                <span>Patient / Customer Details</span>
              </h3>

              <div className="space-y-2 text-xs">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Mobile Number (For SMS / Invoice)</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Doctor Details (Mandatory for Schedule H/H1) */}
              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Prescribing Doctor</span>
                  {hasScheduleDrugs && (
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                      Strictly Required
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={doctorName}
                      onFocus={() => setShowDoctorSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowDoctorSuggestions(false), 120)}
                      onChange={(e) => {
                        setDoctorName(e.target.value);
                        setDoctorId(null);
                        setDoctorRegNo('');
                        setShowDoctorSuggestions(true);
                      }}
                      placeholder="Search Doctor Master"
                      autoComplete="off"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-900 font-medium outline-none focus:bg-white focus:border-blue-500"
                    />
                    {showDoctorSuggestions && doctorSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        {doctorSuggestions.map((doctor) => (
                          <button
                            key={doctor.id}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => selectDoctor(doctor)}
                            className="block w-full px-3 py-2 text-left hover:bg-blue-50"
                          >
                            <span className="block font-bold text-slate-800">{doctor.name}</span>
                            <span className="block text-[10px] text-slate-500">
                              {[doctor.clinic_name, doctor.reg_no].filter(Boolean).join(' · ') || 'Doctor Master'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {doctorId && (
                  <p className="text-[10px] text-blue-700">
                    Doctor Master selected · Registration #: {doctorRegNo || 'Not set—update Doctor Master'}
                  </p>
                )}
                {!doctorId && (
                  <input
                    type="text"
                    value={doctorRegNo}
                    onChange={(e) => setDoctorRegNo(e.target.value)}
                    placeholder="Registration # (manual entry)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-900 font-medium outline-none focus:bg-white focus:border-blue-500"
                  />
                )}
              </div>
            </div>

            {/* Bill Summary & Payment Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center space-x-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <span>Invoice Breakdown</span>
              </h3>

              <div className="space-y-2 text-xs divide-y divide-slate-100">
                <div className="flex justify-between py-1 text-slate-600">
                  <span>Subtotal after item discounts ({cart.length} items):</span>
                  <span className="font-mono font-bold text-slate-900">₹{subtotal.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between py-1 text-slate-600">
                  <span>Manual Bill Discount:</span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={billDiscountType}
                      onChange={(e) => setBillDiscountType(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1 text-slate-800 text-[10px]"
                    >
                      <option value="FIXED">₹ Fixed</option>
                      <option value="PERCENT">Percent</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      max={billDiscountType === 'PERCENT' ? '100' : undefined}
                      step="0.01"
                      value={billDiscountValue}
                      onChange={(e) => setBillDiscountValue(e.target.value)}
                      className="w-20 text-right bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-900 font-mono font-bold outline-none focus:border-blue-500"
                    />
                    <span className="text-[10px]">{billDiscountType === 'PERCENT' ? '%' : '₹'}</span>
                  </div>
                </div>
                {appliedDiscount > 0 && (
                  <div className="text-right text-[10px] text-slate-500">
                    Bill discount applied: ₹{appliedDiscount.toFixed(2)}
                  </div>
                )}

                <div className="pt-3 flex justify-between items-baseline">
                  <div>
                    <span className="font-black text-sm text-slate-900 block">Grand Total</span>
                    <span className="text-[11px] text-slate-400">Inclusive of all taxes</span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-black text-3xl text-emerald-600">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Mode Selector */}
              <div className="pt-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {['CASH', 'UPI', 'CARD', 'CREDIT'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                        paymentMode === mode
                          ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-500/20'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Checkout Button */}
              <button
                onClick={handleCheckout}
                disabled={cart.length === 0 || isProcessing}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-sm rounded-xl shadow-lg shadow-emerald-600/20 flex items-center justify-center space-x-2 transition-all"
              >
                <Printer className="w-5 h-5" />
                <span>{isProcessing ? 'Generating Bill...' : 'Complete Sale & Print (F9)'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: INVOICE HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-black text-base text-slate-900">Recent Completed Invoices</h3>
            <button
              onClick={loadRecentInvoices}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center space-x-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-3">Date & Time</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Payment</th>
                  <th className="py-3 px-3 text-right">Items</th>
                  <th className="py-3 px-3 text-right">Total (₹)</th>
                  <th className="py-3 px-4 text-center">Print Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {recentInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">{inv.invoice_no}</td>
                    <td className="py-3 px-3 text-slate-500">
                      {new Date(inv.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">{inv.customer_name}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {inv.payment_mode}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{inv.items?.length || 0}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">₹{inv.grand_total.toFixed(2)}</td>
                    <td className="py-3 px-4 text-center space-x-2">
                      <button
                        onClick={() => window.open(api.getReceiptUrl(inv.id), '_blank', 'width=400,height=600')}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-all"
                        title="80mm Thermal Receipt"
                      >
                        Thermal Slip
                      </button>
                      <button
                        onClick={() => window.open(api.getA4InvoiceUrl(inv.id), '_blank', 'width=900,height=1000')}
                        className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold transition-all"
                        title="A4 Tax Invoice"
                      >
                        A4 Invoice
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: SALES RETURN */}
      {activeTab === 'returns' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
          <div>
            <h3 className="font-black text-lg text-slate-900">Customer Sales Return & Restocking</h3>
            <p className="text-xs text-slate-500">Look up past sale invoice to return unexpired, undamaged units directly back into batch stock.</p>
          </div>

          <form onSubmit={handleSearchReturnInvoice} className="flex gap-3 max-w-md">
            <input
              type="text"
              value={returnInvoiceNo}
              onChange={(e) => setReturnInvoiceNo(e.target.value)}
              placeholder="Enter Invoice # (e.g. INV-20261116-0001)"
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-500"
            />
            <button
              type="submit"
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
            >
              Search
            </button>
          </form>

          {returnInvoiceData && (
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <div>
                  <span className="font-bold text-slate-900">Invoice: {returnInvoiceData.invoice_no}</span>
                  <span className="text-slate-400 mx-2">•</span>
                  <span className="text-slate-600">Customer: {returnInvoiceData.customer_name}</span>
                </div>
                <div>
                  <span className="text-slate-500">Date: {new Date(returnInvoiceData.created_at).toLocaleDateString()}</span>
                  <span className="text-slate-400 mx-2">•</span>
                  <span className="font-mono font-bold text-blue-700">Paid: ₹{returnInvoiceData.grand_total.toFixed(2)}</span>
                </div>
              </div>

              {/* Items Return Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Medicine Name</th>
                      <th className="py-3 px-3">Batch</th>
                      <th className="py-3 px-3">Unit</th>
                      <th className="py-3 px-3 text-center">Qty Sold</th>
                      <th className="py-3 px-3 text-center">Return Qty</th>
                      <th className="py-3 px-3 text-right">Unit Rate (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {returnInvoiceData.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-3 px-4 font-bold text-slate-900">{it.medicine_name}</td>
                        <td className="py-3 px-3 font-mono text-slate-700">{it.batch_no}</td>
                        <td className="py-3 px-3 text-slate-600">{it.unit_type}</td>
                        <td className="py-3 px-3 text-center font-mono">{it.quantity}</td>
                        <td className="py-3 px-3 text-center">
                          <input
                            type="number"
                            min="0"
                            max={it.quantity}
                            value={returnItems[it.id]?.return_qty || 0}
                            onChange={(e) => {
                              const val = Math.min(it.quantity, Math.max(0, parseInt(e.target.value) || 0));
                              setReturnItems({
                                ...returnItems,
                                [it.id]: {
                                  ...returnItems[it.id],
                                  return_qty: val
                                }
                              });
                            }}
                            className="w-16 text-center bg-slate-50 border border-slate-200 rounded-lg py-1 text-xs font-bold text-slate-900"
                          />
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                          ₹{it.unit_price.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1 text-xs">Return Reason Note</label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <button
                onClick={handleProcessReturn}
                disabled={isProcessing}
                className="px-6 py-3 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center space-x-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Confirm Sales Return & Restock</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* COMPLETED SALE RECEIPT / PRINT MODAL */}
      {showReceipt && completedInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-6 h-6 text-emerald-600" />
                <h3 className="font-extrabold text-slate-900 text-lg">Sale Completed!</h3>
              </div>
              <button onClick={() => setShowReceipt(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice Number:</span>
                <span className="font-mono font-bold text-blue-700">{completedInvoice.invoice_no}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold text-slate-900">{completedInvoice.customer_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method:</span>
                <span className="font-semibold text-slate-900">{completedInvoice.payment_mode}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold">
                <span className="text-slate-900">Total Amount Paid:</span>
                <span className="font-mono text-emerald-600">₹{completedInvoice.grand_total.toFixed(2)}</span>
              </div>
            </div>

            {completedInvoice.pricing_warnings?.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                <div className="text-[11px] font-extrabold text-amber-800">Below-cost pricing warning</div>
                {completedInvoice.pricing_warnings.map((warning, index) => (
                  <p key={index} className="text-[10px] text-amber-800">{warning}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => {
                  window.open(api.getReceiptUrl(completedInvoice.id), '_blank', 'width=400,height=600');
                }}
                className="py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-2 shadow-md shadow-blue-500/20 transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>80mm Thermal Slip</span>
              </button>
              <button
                onClick={() => {
                  window.open(api.getA4InvoiceUrl(completedInvoice.id), '_blank', 'width=900,height=1000');
                }}
                className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl flex items-center justify-center space-x-2 transition-all"
              >
                <FileText className="w-4 h-4" />
                <span>A4 Tax Invoice</span>
              </button>
            </div>

            <button
              onClick={() => setShowReceipt(false)}
              className="w-full py-2.5 text-center text-xs text-slate-500 hover:text-slate-800 font-semibold"
            >
              Close & Next Customer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
