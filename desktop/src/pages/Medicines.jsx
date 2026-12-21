import React, { useState, useEffect } from 'react';
import { 
  Pill, Plus, Search, Filter, Edit, Trash2, 
  Barcode, Check, X, ShieldAlert, ArrowUpDown
} from 'lucide-react';
import { api } from '../services/api';

export default function Medicines({ setActiveTab }) {
  const [medicines, setMedicines] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    barcode: '',
    name: '',
    generic_name: '',
    brand: '',
    manufacturer: '',
    category: 'General',
    dosage_form: 'Tablet',
    strength: '',
    hsn_code: '3004',
    schedule_type: 'GENERAL',
    unit: 'Strips',
    units_per_strip: 10,
    gst_rate: 12.0,
    default_discount_type: 'PERCENT',
    default_discount_value: 0,
    min_stock_alert: 20,
    rack_location: '',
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

  const handleOpenAdd = () => {
    setEditingMed(null);
    setFormData({
      barcode: '',
      name: '',
      generic_name: '',
      brand: '',
      manufacturer: '',
      category: 'General',
      dosage_form: 'Tablet',
      strength: '',
      hsn_code: '3004',
      schedule_type: 'GENERAL',
      unit: 'Strips',
      units_per_strip: 10,
      gst_rate: 12.0,
      default_discount_type: 'PERCENT',
      default_discount_value: 0,
      min_stock_alert: 20,
      rack_location: '',
    });
    setErrorMsg('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (med) => {
    setEditingMed(med);
    setFormData({
      barcode: med.barcode,
      name: med.name,
      generic_name: med.generic_name || '',
      brand: med.brand || '',
      manufacturer: med.manufacturer || '',
      category: med.category || 'General',
      dosage_form: med.dosage_form || 'Tablet',
      strength: med.strength || '',
      hsn_code: med.hsn_code || '3004',
      schedule_type: med.schedule_type || 'GENERAL',
      unit: med.unit || 'Strips',
      units_per_strip: med.units_per_strip || 10,
      gst_rate: med.gst_rate || 12.0,
      default_discount_type: med.default_discount_type || 'PERCENT',
      default_discount_value: med.default_discount_value || 0,
      min_stock_alert: med.min_stock_alert || 20,
      rack_location: med.rack_location || '',
    });
    setErrorMsg('');
    setShowAddModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      const payload = {
        barcode: formData.barcode.trim(),
        name: formData.name.trim(),
        generic_name: formData.generic_name.trim(),
        brand: formData.brand.trim() || formData.name.trim(),
        manufacturer: formData.manufacturer.trim(),
        category: formData.category,
        dosage_form: formData.dosage_form,
        strength: formData.strength.trim(),
        hsn_code: formData.hsn_code.trim(),
        schedule_type: formData.schedule_type,
        unit: formData.unit,
        units_per_strip: Number(formData.units_per_strip),
        gst_rate: Number(formData.gst_rate),
        default_discount_type: formData.default_discount_type,
        default_discount_value: Number(formData.default_discount_value) || 0,
        min_stock_alert: Number(formData.min_stock_alert),
        rack_location: formData.rack_location.trim(),
      };

      if (editingMed) {
        await api.updateMedicine(editingMed.id, payload);
      } else {
        await api.createMedicine(payload);
      }

      setShowAddModal(false);
      loadMedicines();
    } catch (err) {
      setErrorMsg(err.message || 'Operation failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
            <Pill className="w-6 h-6 text-blue-600" />
            <span>Medicines Catalogue Management</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Maintain master medicine records, generic salts, HSN tax codes, pack sizes, and shelf rack locations.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center space-x-2 shadow-md shadow-blue-600/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Add New Medicine</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-8 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medicine brand, generic/salt (e.g. Paracetamol, Augmentin), barcode..."
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-sm"
          />
        </div>

        <div className="md:col-span-4">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full py-2.5 px-3 bg-white border border-slate-200 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-blue-500 shadow-sm font-medium"
          >
            <option value="">All Pharmacological Categories</option>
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

      {/* Medicines Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4">Medicine & Brand</th>
                <th className="py-3.5 px-4">Generic Composition (Salt)</th>
                <th className="py-3.5 px-4">Schedule / Form</th>
                <th className="py-3.5 px-4">HSN & GST</th>
                <th className="py-3.5 px-4">Pack Size</th>
                <th className="py-3.5 px-4">Rack Loc.</th>
                <th className="py-3.5 px-4 text-right">Available Stock</th>
                <th className="py-3.5 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">Loading medicines...</td>
                </tr>
              ) : medicines.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-slate-400">No medicines found matching criteria.</td>
                </tr>
              ) : (
                medicines.map((med) => {
                  const isLow = med.total_loose_units <= med.min_stock_alert;

                  return (
                    <tr key={med.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900 text-sm">{med.name}</div>
                        <div className="text-[11px] text-slate-500 font-medium">
                          Brand: <span className="font-semibold text-slate-700">{med.brand || med.name}</span> • Barcode: <span className="font-mono text-slate-600">{med.barcode}</span>
                        </div>
                        {(Number(med.default_discount_value) || 0) > 0 && (
                          <div className="text-[10px] text-blue-700 font-semibold">
                            POS default: {med.default_discount_type === 'FIXED'
                              ? `₹${Number(med.default_discount_value).toFixed(2)} per line`
                              : `${Number(med.default_discount_value)}%`}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {med.generic_name || '-'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {med.dosage_form}
                          </span>
                          {med.schedule_type !== 'GENERAL' ? (
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold border border-rose-200 text-[10px]">
                              {med.schedule_type}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px]">
                              General
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {med.hsn_code} • <span className="font-bold text-blue-700">{med.gst_rate}%</span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {med.units_per_strip} {med.unit}/strip
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">
                        {med.rack_location || '-'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className={`font-bold font-mono text-sm ${isLow ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {med.total_strips} Strips + {med.remaining_loose} Loose
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {med.total_loose_units} units total {isLow && <span className="text-rose-600 font-bold">(Low!)</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleOpenEdit(med)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit Medicine"
                        >
                          <Edit className="w-4 h-4" />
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

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center space-x-2">
                <Pill className="w-5 h-5 text-blue-600" />
                <span>{editingMed ? 'Edit Medicine Master Record' : 'Register New Medicine Master'}</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Medicine / Trade Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-semibold focus:bg-white focus:outline-none focus:border-blue-600"
                    placeholder="e.g. Dolo 650"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Barcode (EAN-13 / Code-128) *</label>
                  <input
                    type="text"
                    required
                    value={formData.barcode}
                    onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-mono focus:bg-white focus:outline-none focus:border-blue-600"
                    placeholder="e.g. 890103001001"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Generic Name / Salt Composition</label>
                  <input
                    type="text"
                    value={formData.generic_name}
                    onChange={(e) => setFormData({ ...formData, generic_name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                    placeholder="e.g. Paracetamol 650mg"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Brand Name</label>
                  <input
                    type="text"
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                    placeholder="e.g. Micro Labs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Manufacturer</label>
                  <input
                    type="text"
                    value={formData.manufacturer}
                    onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Analgesic & Antipyretic">Analgesic & Antipyretic</option>
                    <option value="Antibiotic">Antibiotic</option>
                    <option value="Antacid & PPI">Antacid & PPI</option>
                    <option value="Cardiovascular & Antihypertensive">Cardiovascular</option>
                    <option value="Antidiabetic">Antidiabetic</option>
                    <option value="Antiallergic & Respiratory">Antiallergic</option>
                    <option value="Cough & Cold">Cough & Cold</option>
                    <option value="Sedative / Anxiolytic">Sedative / Anxiolytic</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Dosage Form</label>
                  <select
                    value={formData.dosage_form}
                    onChange={(e) => setFormData({ ...formData, dosage_form: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="Syrup">Syrup</option>
                    <option value="Injection">Injection</option>
                    <option value="Ointment">Ointment</option>
                    <option value="Drops">Drops</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">HSN Code</label>
                  <input
                    type="text"
                    value={formData.hsn_code}
                    onChange={(e) => setFormData({ ...formData, hsn_code: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">GST Rate (%)</label>
                  <select
                    value={formData.gst_rate}
                    onChange={(e) => setFormData({ ...formData, gst_rate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  >
                    <option value="0.0">0%</option>
                    <option value="5.0">5%</option>
                    <option value="12.0">12%</option>
                    <option value="18.0">18%</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Pack Size (tabs/strip)</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.units_per_strip}
                    onChange={(e) => setFormData({ ...formData, units_per_strip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Schedule Type</label>
                  <select
                    value={formData.schedule_type}
                    onChange={(e) => setFormData({ ...formData, schedule_type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  >
                    <option value="GENERAL">General</option>
                    <option value="SCHEDULE_H">Schedule H</option>
                    <option value="SCHEDULE_H1">Schedule H1</option>
                    <option value="SCHEDULE_X">Schedule X</option>
                    <option value="NARCOTIC">Narcotic</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Shelf Rack Number / Location</label>
                  <input
                    type="text"
                    value={formData.rack_location}
                    onChange={(e) => setFormData({ ...formData, rack_location: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                    placeholder="e.g. Shelf B-2, Drawer 1"
                  />
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Min. Stock Alert Level (units)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.min_stock_alert}
                    onChange={(e) => setFormData({ ...formData, min_stock_alert: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 font-bold block mb-1">Default POS Discount Type</label>
                  <select
                    value={formData.default_discount_type}
                    onChange={(e) => setFormData({ ...formData, default_discount_type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  >
                    <option value="PERCENT">Percentage</option>
                    <option value="FIXED">Fixed amount per cart line</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 font-bold block mb-1">
                    Default Discount ({formData.default_discount_type === 'FIXED' ? '₹ per line' : '%'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={formData.default_discount_type === 'PERCENT' ? '100' : undefined}
                    step="0.01"
                    value={formData.default_discount_value}
                    onChange={(e) => setFormData({ ...formData, default_discount_value: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 font-bold"
                  />
                </div>
                <p className="col-span-2 text-[10px] text-slate-500">
                  Applied automatically when added to POS; fixed discounts apply once to the whole cart line. The cashier can adjust it per bill.
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-md shadow-blue-600/20"
                >
                  {editingMed ? 'Save Changes' : 'Create Medicine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
