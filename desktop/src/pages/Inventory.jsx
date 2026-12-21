import React, { useState, useEffect } from 'react';
import { 
  Package, Plus, Search, Filter, AlertTriangle, 
  ChevronDown, ChevronRight, Edit3, Layers, Calendar, X, Check
} from 'lucide-react';
import { api } from '../services/api';

export default function Inventory() {
  const [medicines, setMedicines] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [expandedMedId, setExpandedMedId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddMedModal, setShowAddMedModal] = useState(false);
  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [activeMedForBatch, setActiveMedForBatch] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // New Medicine Form State
  const [newMed, setNewMed] = useState({
    barcode: '',
    name: '',
    generic_name: '',
    manufacturer: '',
    category: 'General',
    dosage_form: 'Tablet',
    strength: '',
    hsn_code: '3004',
    schedule_type: 'GENERAL',
    units_per_strip: 10,
    gst_rate: 12.0,
    min_stock_alert: 20,
    rack_location: '',
    initial_batch_no: '',
    initial_expiry_date: '',
    initial_purchase_rate: 0,
    initial_mrp: 0,
    initial_sale_rate: 0,
    initial_strips: 0,
    initial_loose: 0,
  });

  // New Batch Form State
  const [newBatch, setNewBatch] = useState({
    batch_no: '',
    expiry_date: '',
    purchase_rate_per_strip: 0,
    mrp_per_strip: 0,
    sale_rate_per_strip: 0,
    quantity_strips: 0,
    quantity_loose_units: 0,
  });

  useEffect(() => {
    loadMedicines();
  }, [searchTerm, selectedCategory]);

  const loadMedicines = async () => {
    try {
      setLoading(true);
      const data = await api.getMedicines({
        search: searchTerm,
        category: selectedCategory || undefined
      });
      setMedicines(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        barcode: newMed.barcode,
        name: newMed.name,
        generic_name: newMed.generic_name,
        manufacturer: newMed.manufacturer,
        category: newMed.category,
        dosage_form: newMed.dosage_form,
        strength: newMed.strength,
        hsn_code: newMed.hsn_code,
        schedule_type: newMed.schedule_type,
        units_per_strip: Number(newMed.units_per_strip),
        gst_rate: Number(newMed.gst_rate),
        min_stock_alert: Number(newMed.min_stock_alert),
        rack_location: newMed.rack_location,
      };

      if (newMed.initial_batch_no && newMed.initial_expiry_date) {
        payload.initial_batch = {
          batch_no: newMed.initial_batch_no,
          expiry_date: newMed.initial_expiry_date,
          purchase_rate_per_strip: Number(newMed.initial_purchase_rate),
          mrp_per_strip: Number(newMed.initial_mrp),
          sale_rate_per_strip: Number(newMed.initial_sale_rate),
          quantity_strips: Number(newMed.initial_strips),
          quantity_loose_units: Number(newMed.initial_loose),
        };
      }

      await api.createMedicine(payload);
      setShowAddMedModal(false);
      loadMedicines();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save medicine');
    }
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    if (!activeMedForBatch) return;
    setErrorMsg('');

    try {
      await api.addBatch(activeMedForBatch.id, {
        batch_no: newBatch.batch_no,
        expiry_date: newBatch.expiry_date,
        purchase_rate_per_strip: Number(newBatch.purchase_rate_per_strip),
        mrp_per_strip: Number(newBatch.mrp_per_strip),
        sale_rate_per_strip: Number(newBatch.sale_rate_per_strip),
        quantity_strips: Number(newBatch.quantity_strips),
        quantity_loose_units: Number(newBatch.quantity_loose_units),
      });
      setShowAddBatchModal(false);
      loadMedicines();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to add batch');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center space-x-2">
            <Package className="w-6 h-6 text-emerald-400" />
            <span>Medicine & Batch Inventory</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time stock tracking with strip & loose tablet breakdown, FEFO expiry, and rack management.
          </p>
        </div>

        <button
          onClick={() => setShowAddMedModal(true)}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl flex items-center space-x-2 shadow-lg shadow-emerald-500/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add New Medicine</span>
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-8 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by name, generic salt, barcode, or manufacturer..."
            className="w-full pl-9 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs placeholder-slate-400 focus:outline-none focus:border-slate-500"
          />
        </div>

        <div className="md:col-span-4">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full py-2.5 px-3 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs focus:outline-none focus:border-slate-500"
          >
            <option value="">All Categories</option>
            <option value="Analgesic & Antipyretic">Analgesic & Antipyretic</option>
            <option value="Antibiotic">Antibiotic</option>
            <option value="Antacid & PPI">Antacid & PPI</option>
            <option value="Cardiovascular & Antihypertensive">Cardiovascular</option>
            <option value="Antidiabetic">Antidiabetic</option>
            <option value="Antiallergic & Respiratory">Antiallergic</option>
            <option value="Cough & Cold">Cough & Cold</option>
            <option value="Sedative / Anxiolytic">Sedative / Anxiolytic</option>
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-3 px-4 w-10"></th>
                <th className="py-3 px-4">Medicine Info</th>
                <th className="py-3 px-4">Schedule / Form</th>
                <th className="py-3 px-4">Pack Size</th>
                <th className="py-3 px-4">Rack Loc.</th>
                <th className="py-3 px-4 text-right">Available Stock</th>
                <th className="py-3 px-4 text-center">Batches</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">Loading medicines catalogue...</td>
                </tr>
              ) : medicines.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">No medicines found matching criteria.</td>
                </tr>
              ) : (
                medicines.map((med) => {
                  const isExpanded = expandedMedId === med.id;
                  const isLowStock = med.total_loose_units <= med.min_stock_alert;

                  return (
                    <React.Fragment key={med.id}>
                      <tr className="hover:bg-slate-750 transition-colors">
                        <td className="py-3 px-4 text-center cursor-pointer" onClick={() => setExpandedMedId(isExpanded ? null : med.id)}>
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-white text-sm">{med.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {med.generic_name} • Barcode: <span className="font-mono text-slate-300">{med.barcode}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 font-medium">
                              {med.dosage_form}
                            </span>
                            {med.schedule_type !== 'GENERAL' ? (
                              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30">
                                {med.schedule_type}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                                General
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-300">
                          {med.units_per_strip} tabs/strip
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-300">
                          {med.rack_location || '-'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className={`font-bold font-mono text-sm ${isLowStock ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {med.total_strips} Strips + {med.remaining_loose} Loose
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Total: {med.total_loose_units} units {isLowStock && '(Low Stock!)'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 font-mono text-xs font-semibold">
                            {med.batch_count}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              setActiveMedForBatch(med);
                              setShowAddBatchModal(true);
                            }}
                            className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-emerald-300 rounded-lg text-xs font-semibold transition-colors"
                          >
                            + Batch
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Batch Sub-Table */}
                      {isExpanded && (
                        <tr className="bg-slate-900/70">
                          <td colSpan="8" className="p-4 pl-12 border-y border-slate-700/60">
                            <div className="space-y-2">
                              <h4 className="font-bold text-xs text-slate-300 flex items-center space-x-1.5">
                                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Active Batches (FEFO Dispensing Order)</span>
                              </h4>
                              {med.batches.length === 0 ? (
                                <p className="text-slate-500 text-xs">No batches added yet. Click "+ Batch" to record stock.</p>
                              ) : (
                                <table className="w-full text-left text-xs bg-slate-950/60 rounded-xl overflow-hidden border border-slate-800">
                                  <thead className="bg-slate-900 text-slate-400 text-[11px] uppercase">
                                    <tr>
                                      <th className="py-2 px-3">Batch No</th>
                                      <th className="py-2 px-3">Expiry Date</th>
                                      <th className="py-2 px-3">Status</th>
                                      <th className="py-2 px-3 text-right">Purchase Rate</th>
                                      <th className="py-2 px-3 text-right">MRP</th>
                                      <th className="py-2 px-3 text-right">Selling Rate</th>
                                      <th className="py-2 px-3 text-right">Strips</th>
                                      <th className="py-2 px-3 text-right">Loose Units</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800">
                                    {med.batches.map((b) => (
                                      <tr key={b.id} className="hover:bg-slate-800/40">
                                        <td className="py-2 px-3 font-mono font-bold text-white">{b.batch_no}</td>
                                        <td className="py-2 px-3 font-mono text-slate-300">{b.expiry_date}</td>
                                        <td className="py-2 px-3">
                                          {b.is_expired ? (
                                            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold text-[10px]">
                                              EXPIRED
                                            </span>
                                          ) : b.days_to_expiry <= 60 ? (
                                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                                              Expires in {b.days_to_expiry}d
                                            </span>
                                          ) : (
                                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">
                                              Good ({b.days_to_expiry}d)
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono text-slate-300">₹{b.purchase_rate_per_strip.toFixed(2)}</td>
                                        <td className="py-2 px-3 text-right font-mono text-slate-300">₹{b.mrp_per_strip.toFixed(2)}</td>
                                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-400">₹{b.sale_rate_per_strip.toFixed(2)}</td>
                                        <td className="py-2 px-3 text-right font-bold text-white">{b.quantity_strips}</td>
                                        <td className="py-2 px-3 text-right font-bold text-white">{b.quantity_loose_units}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add New Medicine Modal */}
      {showAddMedModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-base flex items-center space-x-2">
                <Plus className="w-5 h-5 text-emerald-400" />
                <span>Register New Medicine</span>
              </h3>
              <button onClick={() => setShowAddMedModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateMedicine} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Barcode (EAN-13 / Code-128) *</label>
                  <input
                    type="text"
                    required
                    value={newMed.barcode}
                    onChange={(e) => setNewMed({ ...newMed, barcode: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    placeholder="e.g. 890103009999"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Brand Name *</label>
                  <input
                    type="text"
                    required
                    value={newMed.name}
                    onChange={(e) => setNewMed({ ...newMed, name: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    placeholder="e.g. Dolo 650"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Generic Name / Salt</label>
                  <input
                    type="text"
                    value={newMed.generic_name}
                    onChange={(e) => setNewMed({ ...newMed, generic_name: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    placeholder="e.g. Paracetamol 650mg"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Manufacturer</label>
                  <input
                    type="text"
                    value={newMed.manufacturer}
                    onChange={(e) => setNewMed({ ...newMed, manufacturer: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    placeholder="e.g. Micro Labs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Schedule Type</label>
                  <select
                    value={newMed.schedule_type}
                    onChange={(e) => setNewMed({ ...newMed, schedule_type: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  >
                    <option value="GENERAL">General</option>
                    <option value="SCHEDULE_H">Schedule H</option>
                    <option value="SCHEDULE_H1">Schedule H1</option>
                    <option value="SCHEDULE_X">Schedule X</option>
                    <option value="NARCOTIC">Narcotic</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Pack Size (tabs/strip)</label>
                  <input
                    type="number"
                    min="1"
                    value={newMed.units_per_strip}
                    onChange={(e) => setNewMed({ ...newMed, units_per_strip: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">GST Rate (%)</label>
                  <select
                    value={newMed.gst_rate}
                    onChange={(e) => setNewMed({ ...newMed, gst_rate: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  >
                    <option value="5.0">5%</option>
                    <option value="12.0">12%</option>
                    <option value="18.0">18%</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Rack Location</label>
                  <input
                    type="text"
                    value={newMed.rack_location}
                    onChange={(e) => setNewMed({ ...newMed, rack_location: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    placeholder="e.g. Shelf A-2"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Min Stock Warning Level</label>
                  <input
                    type="number"
                    min="0"
                    value={newMed.min_stock_alert}
                    onChange={(e) => setNewMed({ ...newMed, min_stock_alert: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
              </div>

              <div className="border-t border-slate-800 pt-3">
                <h4 className="font-bold text-slate-300 text-xs mb-2">Optional Initial Batch</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Batch No</label>
                    <input
                      type="text"
                      value={newMed.initial_batch_no}
                      onChange={(e) => setNewMed({ ...newMed, initial_batch_no: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={newMed.initial_expiry_date}
                      onChange={(e) => setNewMed({ ...newMed, initial_expiry_date: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Strips In Stock</label>
                    <input
                      type="number"
                      min="0"
                      value={newMed.initial_strips}
                      onChange={(e) => setNewMed({ ...newMed, initial_strips: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Purchase Cost / Strip</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newMed.initial_purchase_rate}
                      onChange={(e) => setNewMed({ ...newMed, initial_purchase_rate: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">MRP / Strip</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newMed.initial_mrp}
                      onChange={(e) => setNewMed({ ...newMed, initial_mrp: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Sale Price / Strip</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newMed.initial_sale_rate}
                      onChange={(e) => setNewMed({ ...newMed, initial_sale_rate: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddMedModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-xl"
                >
                  Save Medicine
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Batch Modal */}
      {showAddBatchModal && activeMedForBatch && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-base">Add Batch</h3>
                <p className="text-xs text-emerald-400 font-medium">{activeMedForBatch.name}</p>
              </div>
              <button onClick={() => setShowAddBatchModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-200 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddBatch} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Batch Number *</label>
                  <input
                    type="text"
                    required
                    value={newBatch.batch_no}
                    onChange={(e) => setNewBatch({ ...newBatch, batch_no: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white font-mono"
                    placeholder="e.g. BT-901"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={newBatch.expiry_date}
                    onChange={(e) => setNewBatch({ ...newBatch, expiry_date: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-slate-400 block mb-1">Purchase Rate</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newBatch.purchase_rate_per_strip}
                    onChange={(e) => setNewBatch({ ...newBatch, purchase_rate_per_strip: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">MRP</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newBatch.mrp_per_strip}
                    onChange={(e) => setNewBatch({ ...newBatch, mrp_per_strip: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Sale Rate</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newBatch.sale_rate_per_strip}
                    onChange={(e) => setNewBatch({ ...newBatch, sale_rate_per_strip: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Strips In Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newBatch.quantity_strips}
                    onChange={(e) => setNewBatch({ ...newBatch, quantity_strips: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Loose Units</label>
                  <input
                    type="number"
                    min="0"
                    value={newBatch.quantity_loose_units}
                    onChange={(e) => setNewBatch({ ...newBatch, quantity_loose_units: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddBatchModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-xl"
                >
                  Add Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
