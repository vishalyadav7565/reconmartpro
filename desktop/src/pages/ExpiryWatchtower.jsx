import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, ShieldAlert, CheckCircle, Clock, 
  Trash2, RotateCcw, Search, Filter, RefreshCw, X,
  Calendar, Layers, DollarSign
} from 'lucide-react';
import { api } from '../services/api';

export default function ExpiryWatchtower() {
  const [activeTier, setActiveTier] = useState('30'); // '30', '60', '90', 'expired'
  const [expiringBatches, setExpiringBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState({
    expiredCount: 0,
    expiredLoss: 0,
    tier30Count: 0,
    tier60Count: 0,
    tier90Count: 0,
  });

  // Action modals
  const [showQuarantineModal, setShowQuarantineModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [quarantineNotes, setQuarantineNotes] = useState('Stock past expiration date quarantined for safe disposal.');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    loadExpiryData();
  }, [activeTier]);

  const loadExpiryData = async () => {
    try {
      setLoading(true);
      setErrorMsg('');

      // Fetch all tiers to compute summary statistics
      const [all90, allExpired] = await Promise.all([
        api.getExpiringSoon(90),
        api.getAllBatches({ expired_only: true })
      ]);

      const t30 = all90.filter(b => !b.is_expired && b.days_to_expiry <= 30);
      const t60 = all90.filter(b => !b.is_expired && b.days_to_expiry > 30 && b.days_to_expiry <= 60);
      const t90 = all90.filter(b => !b.is_expired && b.days_to_expiry > 60 && b.days_to_expiry <= 90);

      let expiredLossVal = 0;
      allExpired.forEach(b => {
        const costPerLoose = (b.purchase_rate_per_strip || 0) / (b.units_per_strip || 10);
        expiredLossVal += ((b.quantity_strips || 0) * (b.purchase_rate_per_strip || 0)) + ((b.quantity_loose_units || 0) * costPerLoose);
      });

      setStats({
        expiredCount: allExpired.length,
        expiredLoss: expiredLossVal,
        tier30Count: t30.length,
        tier60Count: t60.length,
        tier90Count: t90.length,
      });

      if (activeTier === 'expired') {
        setExpiringBatches(allExpired);
      } else if (activeTier === '30') {
        setExpiringBatches(t30);
      } else if (activeTier === '60') {
        setExpiringBatches(t60);
      } else {
        setExpiringBatches(t90);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to load expiry records from server.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenQuarantine = (batch) => {
    setSelectedBatch(batch);
    setQuarantineNotes(`Quarantined expired batch ${batch.batch_no} of ${batch.medicine_name}`);
    setShowQuarantineModal(true);
  };

  const handleConfirmQuarantine = async () => {
    if (!selectedBatch) return;
    try {
      setIsProcessing(true);
      setErrorMsg('');

      // Adjust batch to 0 strips and 0 loose with EXPIRED_DISPOSAL
      await api.adjustStock({
        batch_id: selectedBatch.id,
        quantity_strips: 0,
        quantity_loose_units: 0,
        reason: 'EXPIRED_DISPOSAL',
        notes: quarantineNotes,
      });

      setSuccessMsg(`Batch ${selectedBatch.batch_no} written off and quarantined.`);
      setShowQuarantineModal(false);
      loadExpiryData();
    } catch (err) {
      setErrorMsg(err.message || 'Error writing off expired batch');
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredBatches = expiringBatches.filter(b => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      (b.medicine_name && b.medicine_name.toLowerCase().includes(term)) ||
      (b.batch_no && b.batch_no.toLowerCase().includes(term))
    );
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center shadow-md shadow-amber-500/20 text-white">
            <AlertTriangle className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Expiry Watchtower & Quarantine</h1>
            <p className="text-xs text-slate-500 font-medium">Proactive Drug Expiration Surveillance & Safe Disposal</p>
          </div>
        </div>

        <button
          onClick={loadExpiryData}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Watchtower</span>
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

      {/* 4 Expiry Tier Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tier 1: Already Expired */}
        <div 
          onClick={() => setActiveTier('expired')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm ${
            activeTier === 'expired'
              ? 'bg-rose-50 border-rose-300 ring-2 ring-rose-400'
              : 'bg-white border-slate-200 hover:border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-rose-700 uppercase tracking-wider">Already Expired</span>
            <div className="p-1.5 rounded-lg bg-rose-100 text-rose-700">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-3xl font-black text-rose-700 font-mono">{stats.expiredCount}</div>
          <p className="text-[11px] text-rose-600 font-medium mt-1">
            ₹{stats.expiredLoss.toFixed(2)} cost loss • Strict sale block
          </p>
        </div>

        {/* Tier 2: Expiring < 30 Days */}
        <div 
          onClick={() => setActiveTier('30')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm ${
            activeTier === '30'
              ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400'
              : 'bg-white border-slate-200 hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-amber-700 uppercase tracking-wider">Expiring &lt; 30 Days</span>
            <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-3xl font-black text-amber-700 font-mono">{stats.tier30Count}</div>
          <p className="text-[11px] text-amber-600 font-medium mt-1">High risk • Prioritize FEFO sale</p>
        </div>

        {/* Tier 3: Expiring < 60 Days */}
        <div 
          onClick={() => setActiveTier('60')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm ${
            activeTier === '60'
              ? 'bg-yellow-50 border-yellow-300 ring-2 ring-yellow-400'
              : 'bg-white border-slate-200 hover:border-yellow-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-yellow-700 uppercase tracking-wider">Expiring &lt; 60 Days</span>
            <div className="p-1.5 rounded-lg bg-yellow-100 text-yellow-700">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-3xl font-black text-yellow-700 font-mono">{stats.tier60Count}</div>
          <p className="text-[11px] text-yellow-600 font-medium mt-1">Moderate risk • Supplier return window</p>
        </div>

        {/* Tier 4: Expiring < 90 Days */}
        <div 
          onClick={() => setActiveTier('90')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer shadow-sm ${
            activeTier === '90'
              ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-400'
              : 'bg-white border-slate-200 hover:border-blue-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-blue-700 uppercase tracking-wider">Expiring &lt; 90 Days</span>
            <div className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-3xl font-black text-blue-700 font-mono">{stats.tier90Count}</div>
          <p className="text-[11px] text-blue-600 font-medium mt-1">Upcoming threshold alert</p>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medicine or batch number..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:bg-white focus:border-blue-500"
          />
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Showing <strong>{filteredBatches.length}</strong> batches in tier: <strong>
            {activeTier === 'expired' ? 'Already Expired' : `< ${activeTier} Days`}
          </strong>
        </div>
      </div>

      {/* Batches Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Medicine Description</th>
                <th className="py-3 px-3">Batch Number</th>
                <th className="py-3 px-3">Expiry Date</th>
                <th className="py-3 px-3 text-center">Days Remaining</th>
                <th className="py-3 px-3 text-center">Remaining Stock</th>
                <th className="py-3 px-3 text-right">Cost Value at Risk</th>
                <th className="py-3 px-3">Supplier</th>
                <th className="py-3 px-4 text-center">Safe Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan="8" className="text-center py-10 text-slate-400">Loading watchtower data...</td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan="8" className="text-center py-12 text-slate-400">
                    <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                    <p className="font-semibold text-slate-600">No batches currently match this expiry window!</p>
                  </td>
                </tr>
              ) : (
                filteredBatches.map((b) => {
                  const isExpired = b.is_expired;
                  const costPerLoose = (b.purchase_rate_per_strip || 0) / (b.units_per_strip || 10);
                  const totalCostAtRisk = ((b.quantity_strips || 0) * (b.purchase_rate_per_strip || 0)) + ((b.quantity_loose_units || 0) * costPerLoose);

                  return (
                    <tr key={b.id} className={`hover:bg-slate-50/70 transition-colors ${isExpired ? 'bg-rose-50/30' : ''}`}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{b.medicine_name}</div>
                        <div className="text-[10px] text-slate-400">Schedule: {b.schedule_type || 'GENERAL'}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-800">{b.batch_no}</td>
                      <td className="py-3 px-3">
                        <span className={`font-semibold ${isExpired ? 'text-rose-700' : 'text-slate-800'}`}>
                          {b.expiry_date}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        {isExpired ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                            EXPIRED
                          </span>
                        ) : (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.days_to_expiry <= 30
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {b.days_to_expiry} days left
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-900">
                        {b.quantity_strips} strips {b.quantity_loose_units > 0 && `+ ${b.quantity_loose_units} loose`}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-rose-600">
                        ₹{totalCostAtRisk.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{b.supplier_name || 'N/A'}</td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => handleOpenQuarantine(b)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold shadow-sm transition-all"
                        >
                          Quarantine / Write-Off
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

      {/* QUARANTINE / WRITE-OFF MODAL */}
      {showQuarantineModal && selectedBatch && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2 text-rose-600">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="font-extrabold text-slate-900 text-lg">Quarantine Batch Stock</h3>
              </div>
              <button onClick={() => setShowQuarantineModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>

            <p className="text-xs text-slate-600">
              This action will adjust the stock of batch <strong>{selectedBatch.batch_no}</strong> ({selectedBatch.medicine_name}) to <strong>0</strong> and log an official audit trail under <code className="bg-slate-100 px-1 py-0.5 rounded text-rose-700 font-mono">EXPIRED_DISPOSAL</code>.
            </p>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Current Strips:</span>
                <span className="font-mono font-bold">{selectedBatch.quantity_strips}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Expiry Date:</span>
                <span className="font-semibold text-rose-600">{selectedBatch.expiry_date}</span>
              </div>
            </div>

            <div>
              <label className="text-slate-600 font-semibold block mb-1 text-xs">Quarantine Audit Note</label>
              <textarea
                rows="2"
                value={quarantineNotes}
                onChange={(e) => setQuarantineNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 outline-none focus:border-rose-500"
              />
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowQuarantineModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmQuarantine}
                disabled={isProcessing}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-500/20"
              >
                Confirm Write-Off
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
