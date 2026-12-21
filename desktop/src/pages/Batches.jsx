import React, { useState, useEffect } from 'react';
import { 
  Layers, Plus, Search, Filter, AlertTriangle, 
  RotateCw, ArrowRightLeft, DollarSign, Calendar,
  CheckCircle, X, ShieldAlert, Package, TrendingUp
} from 'lucide-react';
import { api } from '../services/api';

export default function Batches() {
  const [batches, setBatches] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [valuation, setValuation] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterExpired, setFilterExpired] = useState(false);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);

  // Messages
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add Batch Form
  const [batchForm, setBatchForm] = useState({
    medicine_id: '',
    batch_no: '',
    barcode: '',
    mfg_date: '',
    expiry_date: '',
    purchase_rate_per_strip: 0,
    mrp_per_strip: 0,
    sale_rate_per_strip: 0,
    quantity_strips: 0,
    quantity_loose_units: 0,
    supplier_id: '',
  });

  // Adjust Form
  const [adjustForm, setAdjustForm] = useState({
    quantity_strips: 0,
    quantity_loose_units: 0,
    reason: 'PHYSICAL_RECONCILIATION',
    notes: '',
  });

  // Transfer Form
  const [transferForm, setTransferForm] = useState({
    from_counter: 'Main Store',
    to_counter: 'Counter 2',
    quantity_strips: 1,
    notes: '',
  });

  useEffect(() => {
    loadData();
  }, [searchTerm, filterExpired]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [batchList, medList, suppList, val] = await Promise.all([
        api.getAllBatches({
          search: searchTerm,
          expired_only: filterExpired
        }),
        api.getMedicines(),
        api.getSuppliers(),
        api.getInventoryValuation()
      ]);
      setBatches(batchList);
      setMedicines(medList);
      setSuppliers(suppList);
      setValuation(val);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (!batchForm.medicine_id || !batchForm.batch_no || !batchForm.expiry_date) {
      setErrorMsg('Please specify Medicine, Batch Number, and Expiry Date.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      const payload = {
        batch_no: batchForm.batch_no.trim(),
        mfg_date: batchForm.mfg_date || null,
        expiry_date: batchForm.expiry_date,
        purchase_rate_per_strip: parseFloat(batchForm.purchase_rate_per_strip) || 0,
        mrp_per_strip: parseFloat(batchForm.mrp_per_strip) || 0,
        sale_rate_per_strip: parseFloat(batchForm.sale_rate_per_strip) || 0,
        quantity_strips: parseInt(batchForm.quantity_strips) || 0,
        quantity_loose_units: parseInt(batchForm.quantity_loose_units) || 0,
        supplier_id: batchForm.supplier_id ? parseInt(batchForm.supplier_id) : null,
      };

      await api.addBatch(batchForm.medicine_id, payload);
      setSuccessMsg(`Batch ${payload.batch_no} created successfully!`);
      setShowAddBatchModal(false);
      resetBatchForm();
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error creating batch');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetBatchForm = () => {
    setBatchForm({
      medicine_id: '',
      batch_no: '',
      barcode: '',
      mfg_date: '',
      expiry_date: '',
      purchase_rate_per_strip: 0,
      mrp_per_strip: 0,
      sale_rate_per_strip: 0,
      quantity_strips: 0,
      quantity_loose_units: 0,
      supplier_id: '',
    });
  };

  const handleOpenAdjust = (batch) => {
    setSelectedBatch(batch);
    setAdjustForm({
      quantity_strips: batch.quantity_strips,
      quantity_loose_units: batch.quantity_loose_units,
      reason: 'PHYSICAL_RECONCILIATION',
      notes: '',
    });
    setShowAdjustModal(true);
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await api.adjustStock({
        batch_id: selectedBatch.id,
        quantity_strips: parseInt(adjustForm.quantity_strips) || 0,
        quantity_loose_units: parseInt(adjustForm.quantity_loose_units) || 0,
        reason: adjustForm.reason,
        notes: adjustForm.notes,
      });

      setSuccessMsg(`Stock for batch ${selectedBatch.batch_no} adjusted successfully.`);
      setShowAdjustModal(false);
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error adjusting stock');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenTransfer = (batch) => {
    setSelectedBatch(batch);
    setTransferForm({
      from_counter: 'Main Store',
      to_counter: 'Counter 2',
      quantity_strips: Math.min(1, batch.quantity_strips),
      notes: '',
    });
    setShowTransferModal(true);
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (!selectedBatch) return;

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await api.transferStock({
        batch_id: selectedBatch.id,
        from_counter: transferForm.from_counter,
        to_counter: transferForm.to_counter,
        quantity_strips: parseInt(transferForm.quantity_strips) || 1,
        notes: transferForm.notes,
      });

      setSuccessMsg(`Transferred ${transferForm.quantity_strips} strips of batch ${selectedBatch.batch_no} to ${transferForm.to_counter}.`);
      setShowTransferModal(false);
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error transferring stock');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
            <Layers className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Batch Inventory & Valuation</h1>
            <p className="text-xs text-slate-500 font-medium">Granular FEFO Batch Traceability • Stock Adjustments & Counter Transfers</p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => setShowAddBatchModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Batch</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between shadow-sm">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Real-Time Valuation KPI Cards */}
      {valuation && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Inventory Cost Value</span>
              <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-slate-900 font-mono">
              ₹{valuation.total_cost_valuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Exact cost paid across all batches</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Stock MRP Value</span>
              <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-emerald-600 font-mono">
              ₹{valuation.total_mrp_valuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Total printed MRP retail worth</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Expected Gross Margin</span>
              <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-indigo-700 font-mono">
              ₹{valuation.unrealized_gross_margin.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Retail margin upon complete sale</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Active Stock</span>
              <div className="p-2 rounded-xl bg-slate-50 text-slate-600">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-black text-slate-900 font-mono">
              {valuation.total_unopened_strips} <span className="text-xs font-bold text-slate-400">strips</span> + {valuation.total_loose_tablets} <span className="text-xs font-bold text-slate-400">loose</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Across {valuation.total_active_medicines} active medicines</p>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by batch # or medicine..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-500"
          />
        </div>

        <div className="flex items-center space-x-3 w-full sm:w-auto">
          <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={filterExpired}
              onChange={(e) => setFilterExpired(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
            />
            <span>Show Expired Batches Only</span>
          </label>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Medicine Name</th>
                <th className="py-3 px-3">Batch #</th>
                <th className="py-3 px-3">Expiry Date</th>
                <th className="py-3 px-3 text-right">Cost / Strip</th>
                <th className="py-3 px-3 text-right">MRP / Strip</th>
                <th className="py-3 px-3 text-right">Sale / Strip</th>
                <th className="py-3 px-3 text-center">Available Stock</th>
                <th className="py-3 px-3">Supplier</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan="9" className="text-center py-10 text-slate-400">Loading batch records...</td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-10 text-slate-400">No batches match current filter.</td>
                </tr>
              ) : (
                batches.map((b) => {
                  const isExpired = b.is_expired;
                  const isNearExpiry = b.days_to_expiry <= 60 && !isExpired;

                  return (
                    <tr key={b.id} className={`hover:bg-slate-50/70 transition-colors ${isExpired ? 'bg-rose-50/30' : ''}`}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{b.medicine_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Barcode: {b.barcode || 'N/A'}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-800">{b.batch_no}</td>
                      <td className="py-3 px-3">
                        <div className="flex items-center space-x-1.5">
                          <span className={`font-semibold ${
                            isExpired ? 'text-rose-600' : isNearExpiry ? 'text-amber-600' : 'text-slate-700'
                          }`}>
                            {b.expiry_date}
                          </span>
                          {isExpired && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-800">
                              EXPIRED
                            </span>
                          )}
                          {isNearExpiry && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                              {b.days_to_expiry}d
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">₹{b.purchase_rate_per_strip.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">₹{b.mrp_per_strip.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">₹{b.sale_rate_per_strip.toFixed(2)}</td>
                      <td className="py-3 px-3 text-center">
                        <span className="font-mono font-bold text-slate-900">{b.quantity_strips} strips</span>
                        {b.quantity_loose_units > 0 && (
                          <span className="text-slate-400 text-[10px] block font-mono">+{b.quantity_loose_units} loose</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{b.supplier_name || 'Direct'}</td>
                      <td className="py-3 px-4 text-center space-x-2">
                        <button
                          onClick={() => handleOpenAdjust(b)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-all"
                          title="Stock Adjustment"
                        >
                          Adjust
                        </button>
                        <button
                          onClick={() => handleOpenTransfer(b)}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-bold transition-all"
                          title="Counter Transfer"
                        >
                          Transfer
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: ADD NEW BATCH */}
      {showAddBatchModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Add New Medicine Batch</h3>
              <button onClick={() => setShowAddBatchModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBatch} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Select Medicine *</label>
                <select
                  value={batchForm.medicine_id}
                  onChange={(e) => setBatchForm({ ...batchForm, medicine_id: e.target.value })}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                >
                  <option value="">-- Choose Medicine --</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.generic_name})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Batch Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. B-9941"
                    value={batchForm.batch_no}
                    onChange={(e) => setBatchForm({ ...batchForm, batch_no: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={batchForm.expiry_date}
                    onChange={(e) => setBatchForm({ ...batchForm, expiry_date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Purchase Rate / Strip (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchForm.purchase_rate_per_strip}
                    onChange={(e) => setBatchForm({ ...batchForm, purchase_rate_per_strip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">MRP / Strip (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchForm.mrp_per_strip}
                    onChange={(e) => setBatchForm({ ...batchForm, mrp_per_strip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Sale Rate / Strip (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchForm.sale_rate_per_strip}
                    onChange={(e) => setBatchForm({ ...batchForm, sale_rate_per_strip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Quantity (Strips)</label>
                  <input
                    type="number"
                    value={batchForm.quantity_strips}
                    onChange={(e) => setBatchForm({ ...batchForm, quantity_strips: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">Supplier</label>
                  <select
                    value={batchForm.supplier_id}
                    onChange={(e) => setBatchForm({ ...batchForm, supplier_id: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium outline-none focus:border-blue-500"
                  >
                    <option value="">-- Direct / Unknown --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddBatchModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-500/20"
                >
                  Save Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADJUST STOCK */}
      {showAdjustModal && selectedBatch && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Adjust Batch Stock</h3>
              <button onClick={() => setShowAdjustModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div className="font-bold text-slate-900">{selectedBatch.medicine_name}</div>
              <div className="text-slate-500">Batch: {selectedBatch.batch_no} • Current: {selectedBatch.quantity_strips} strips, {selectedBatch.quantity_loose_units} loose</div>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">New Strips Count</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.quantity_strips}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity_strips: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">New Loose Units</label>
                  <input
                    type="number"
                    min="0"
                    value={adjustForm.quantity_loose_units}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantity_loose_units: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Adjustment Reason *</label>
                <select
                  value={adjustForm.reason}
                  onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                >
                  <option value="PHYSICAL_RECONCILIATION">Physical Count Reconciliation</option>
                  <option value="DAMAGED_STOCK">Damaged / Broken Packaging</option>
                  <option value="EXPIRED_DISPOSAL">Expired Stock Disposal / Quarantine</option>
                </select>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Audit Notes</label>
                <input
                  type="text"
                  placeholder="Optional verification note..."
                  value={adjustForm.notes}
                  onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-500/20"
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: TRANSFER COUNTER STOCK */}
      {showTransferModal && selectedBatch && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Stock Transfer Between Counters</h3>
              <button onClick={() => setShowTransferModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div className="font-bold text-slate-900">{selectedBatch.medicine_name}</div>
              <div className="text-slate-500">Batch: {selectedBatch.batch_no} • Total available: {selectedBatch.quantity_strips} strips</div>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">From Location</label>
                  <input
                    type="text"
                    value={transferForm.from_counter}
                    onChange={(e) => setTransferForm({ ...transferForm, from_counter: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-semibold block mb-1">To Location</label>
                  <input
                    type="text"
                    value={transferForm.to_counter}
                    onChange={(e) => setTransferForm({ ...transferForm, to_counter: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Transfer Quantity (Strips)</label>
                <input
                  type="number"
                  min="1"
                  max={selectedBatch.quantity_strips}
                  value={transferForm.quantity_strips}
                  onChange={(e) => setTransferForm({ ...transferForm, quantity_strips: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Counter 2 replenishment"
                  value={transferForm.notes}
                  onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-500/20"
                >
                  Transfer Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
