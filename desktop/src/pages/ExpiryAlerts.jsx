import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, AlertCircle, Clock, ShieldX, 
  RotateCcw, ArrowDownRight, PackageX, CheckCircle
} from 'lucide-react';
import { api } from '../services/api';

export default function ExpiryAlerts() {
  const [expiringBatches, setExpiringBatches] = useState([]);
  const [lowStockMeds, setLowStockMeds] = useState([]);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAlerts();
  }, []);

  const loadAlerts = async () => {
    try {
      setLoading(true);
      const [expData, lowData] = await Promise.all([
        api.getExpiringSoon(90),
        api.getLowStock()
      ]);
      setExpiringBatches(expData);
      setLowStockMeds(lowData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const expiredCount = expiringBatches.filter(b => b.urgency === 'EXPIRED').length;
  const criticalCount = expiringBatches.filter(b => b.urgency === 'CRITICAL_30').length;
  const warningCount = expiringBatches.filter(b => b.urgency === 'WARNING_60').length;
  const attentionCount = expiringBatches.filter(b => b.urgency === 'ATTENTION_90').length;

  const filteredBatches = expiringBatches.filter(b => {
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'EXPIRED') return b.urgency === 'EXPIRED';
    if (activeFilter === 'CRITICAL_30') return b.urgency === 'CRITICAL_30';
    if (activeFilter === 'WARNING_60') return b.urgency === 'WARNING_60';
    if (activeFilter === 'ATTENTION_90') return b.urgency === 'ATTENTION_90';
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center space-x-2">
          <AlertTriangle className="w-6 h-6 text-amber-400" />
          <span>Expiry & Low Stock Alerts</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Monitor batches nearing expiration to prevent financial loss and ensure timely distributor returns.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-2xl p-4 flex items-center space-x-3 shadow-lg">
          <div className="p-3 bg-rose-500/20 rounded-xl text-rose-400">
            <PackageX className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-rose-400 font-mono">{expiredCount}</div>
            <div className="text-xs font-semibold text-rose-200">Expired Batches</div>
          </div>
        </div>

        <div className="bg-amber-950/40 border border-amber-800/80 rounded-2xl p-4 flex items-center space-x-3 shadow-lg">
          <div className="p-3 bg-amber-500/20 rounded-xl text-amber-400">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-amber-400 font-mono">{criticalCount}</div>
            <div className="text-xs font-semibold text-amber-200">&lt; 30 Days (Critical)</div>
          </div>
        </div>

        <div className="bg-yellow-950/30 border border-yellow-800/60 rounded-2xl p-4 flex items-center space-x-3 shadow-lg">
          <div className="p-3 bg-yellow-500/20 rounded-xl text-yellow-400">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-yellow-400 font-mono">{warningCount}</div>
            <div className="text-xs font-semibold text-yellow-200">30-60 Days</div>
          </div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-center space-x-3 shadow-lg">
          <div className="p-3 bg-emerald-500/20 rounded-xl text-emerald-400">
            <ArrowDownRight className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-extrabold text-emerald-400 font-mono">{lowStockMeds.length}</div>
            <div className="text-xs font-semibold text-slate-200">Low Stock Items</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex space-x-2 border-b border-slate-800 pb-2">
        {[
          { id: 'ALL', label: `All Expiries (${expiringBatches.length})` },
          { id: 'EXPIRED', label: `Expired (${expiredCount})` },
          { id: 'CRITICAL_30', label: `< 30 Days (${criticalCount})` },
          { id: 'WARNING_60', label: `30-60 Days (${warningCount})` },
          { id: 'LOW_STOCK', label: `Low Stock Items (${lowStockMeds.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeFilter === tab.id
                ? 'bg-slate-800 text-emerald-400 border border-slate-700'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Table */}
      {activeFilter === 'LOW_STOCK' ? (
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">Medicine</th>
                <th className="py-3 px-4">Rack</th>
                <th className="py-3 px-4 text-right">Available Stock</th>
                <th className="py-3 px-4 text-right">Min Threshold</th>
                <th className="py-3 px-4 text-center">Deficit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {lowStockMeds.map((m) => (
                <tr key={m.id} className="hover:bg-slate-750">
                  <td className="py-3 px-4 font-bold text-white">{m.name}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{m.rack_location || '-'}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-rose-400">{m.total_loose_units} units</td>
                  <td className="py-3 px-4 text-right font-mono text-slate-400">{m.min_stock_alert} units</td>
                  <td className="py-3 px-4 text-center">
                    <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 font-bold">
                      -{m.min_stock_alert - m.total_loose_units} units
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">Medicine & Batch</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Days Left</th>
                <th className="py-3 px-4 text-right">Strips in Stock</th>
                <th className="py-3 px-4 text-right">Loose Tablets</th>
                <th className="py-3 px-4 text-right">Purchase Value</th>
                <th className="py-3 px-4 text-center">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {filteredBatches.map((b) => {
                const isExp = b.urgency === 'EXPIRED';
                const totalCost = (b.quantity_strips * b.purchase_rate_per_strip) + 
                  (b.quantity_loose_units * b.cost_per_unit);

                return (
                  <tr key={b.id} className="hover:bg-slate-750">
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{b.medicine_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">Batch: {b.batch_no}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-300">{b.expiry_date}</td>
                    <td className="py-3 px-4 font-mono">
                      {isExp ? (
                        <span className="text-rose-400 font-bold">Expired {Math.abs(b.days_to_expiry)}d ago</span>
                      ) : (
                        <span className="text-amber-400 font-bold">{b.days_to_expiry} days</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white">{b.quantity_strips}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-white">{b.quantity_loose_units}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300">₹{totalCost.toFixed(2)}</td>
                    <td className="py-3 px-4 text-center">
                      {isExp ? (
                        <span className="px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-400 font-bold border border-rose-500/30 text-[10px]">
                          DESTROY / RETURN
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 text-[10px]">
                          DISPENSE FEFO FIRST
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
