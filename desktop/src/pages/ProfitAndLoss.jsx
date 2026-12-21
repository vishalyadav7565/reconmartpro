import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, Calendar, Download, DollarSign, 
  Percent, ArrowUpRight, ArrowDownRight, Layers,
  Receipt, Filter, RefreshCw, BarChart2
} from 'lucide-react';
import { api } from '../services/api';

export default function ProfitAndLoss() {
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1); // 1st of current month
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [pnlData, setPnlData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activePeriod, setActivePeriod] = useState('month');
  const [activeTab, setActiveTab] = useState('medicine'); // 'medicine', 'batch'

  useEffect(() => {
    loadPnL();
  }, [startDate, endDate]);

  const loadPnL = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const data = await api.getPnL({ start_date: startDate, end_date: endDate });
      setPnlData(data);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to load Profit & Loss report');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPeriod = (period) => {
    const today = new Date();
    setActivePeriod(period);
    if (period === 'today') {
      const todayStr = today.toISOString().split('T')[0];
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (period === 'month') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
      setStartDate(firstDay);
      setEndDate(today.toISOString().split('T')[0]);
    } else if (period === 'year') {
      const firstJan = new Date(today.getFullYear(), 0, 1).toISOString().split('T')[0];
      setStartDate(firstJan);
      setEndDate(today.toISOString().split('T')[0]);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header & Range Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shadow-md shadow-emerald-500/20 text-white">
            <TrendingUp className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Profit & Loss Financial Statement</h1>
            <p className="text-xs text-slate-500 font-medium">True COGS Batch-Level Cost Accounting • Real Operating Margins</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={loadPnL}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => {
              window.open(api.exportPnLCsvUrl(startDate, endDate), '_blank');
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Date Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleQuickPeriod('today')}
            className={`px-3 py-1.5 rounded-lg text-xs border ${
              activePeriod === 'today'
                ? 'bg-blue-50 border-blue-200 text-blue-700 font-bold'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 font-semibold'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => handleQuickPeriod('month')}
            className={`px-3 py-1.5 rounded-lg text-xs border ${
              activePeriod === 'month'
                ? 'bg-blue-50 border-blue-200 text-blue-700 font-bold'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 font-semibold'
            }`}
          >
            This Month
          </button>
          <button
            onClick={() => handleQuickPeriod('year')}
            className={`px-3 py-1.5 rounded-lg text-xs border ${
              activePeriod === 'year'
                ? 'bg-blue-50 border-blue-200 text-blue-700 font-bold'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 font-semibold'
            }`}
          >
            This Year (YTD)
          </button>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <span className="text-slate-500 font-medium">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => { setActivePeriod('custom'); setStartDate(e.target.value); }}
            className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-900 font-semibold"
          />
          <span className="text-slate-500 font-medium">To:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => { setActivePeriod('custom'); setEndDate(e.target.value); }}
            className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-900 font-semibold"
          />
        </div>
      </div>

      {/* 6 Key Financial Metric Cards */}
      {pnlData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Total Sales */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Sales Revenue</span>
            <div className="mt-2 text-3xl font-black text-slate-900 font-mono">
              ₹{Number(pnlData.summary.total_sales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Discounts given: ₹{Number(pnlData.summary.discounts ?? pnlData.summary.total_discounts ?? 0).toFixed(2)}
            </p>
          </div>

          {/* 2. Actual COGS */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Cost of Goods Sold (COGS)</span>
            <div className="mt-2 text-3xl font-black text-rose-600 font-mono">
              ₹{pnlData.summary.total_cogs.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Based on exact batch cost of dispensed units</p>
          </div>

          {/* 3. Gross Profit */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Gross Profit</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                {pnlData.summary.gross_margin_pct}% Margin
              </span>
            </div>
            <div className="mt-2 text-3xl font-black text-blue-700 font-mono">
              ₹{pnlData.summary.gross_profit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Sales revenue minus batch acquisition cost</p>
          </div>

          {/* 4. Operating Expenses */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Operating Expenses</span>
            <div className="mt-2 text-3xl font-black text-amber-600 font-mono">
              ₹{pnlData.summary.operating_expenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Rent, electricity, salaries, store maintenance</p>
          </div>

          {/* 5. Net Profit (True Bottom Line) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm sm:col-span-2">
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Net Profit (True Bottom Line)</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800">
                {pnlData.summary.net_margin_pct}% Net Margin
              </span>
            </div>
            <div className="mt-2 text-4xl font-black text-emerald-600 font-mono">
              ₹{pnlData.summary.net_profit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-1">
              Gross profit (₹{pnlData.summary.gross_profit.toFixed(2)}) minus operating expenses (₹{pnlData.summary.operating_expenses.toFixed(2)})
            </p>
          </div>
        </div>
      )}

      {/* Breakdown Tabs: Profit by Medicine vs Profit by Batch */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveTab('medicine')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'medicine' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Profit by Medicine ({pnlData?.profit_by_medicine?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('batch')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'batch' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Profit by Batch ({pnlData?.profit_by_batch?.length || 0})
            </button>
          </div>
        </div>

        {activeTab === 'medicine' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Medicine Description</th>
                  <th className="py-3 px-3 text-center">Units Sold</th>
                  <th className="py-3 px-3 text-right">Revenue (₹)</th>
                  <th className="py-3 px-3 text-right">Actual COGS (₹)</th>
                  <th className="py-3 px-3 text-right">Profit Earned (₹)</th>
                  <th className="py-3 px-4 text-center">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {loading ? (
                  <tr><td colSpan="6" className="text-center py-10 text-slate-400">Calculating financial metrics...</td></tr>
                ) : !pnlData?.profit_by_medicine || pnlData.profit_by_medicine.length === 0 ? (
                  <tr><td colSpan="6" className="text-center py-10 text-slate-400">No sales recorded during this date window.</td></tr>
                ) : (
                  pnlData.profit_by_medicine.map((m, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{m.medicine_name}</td>
                      <td className="py-3 px-3 text-center font-mono font-semibold text-slate-800">{m.quantity_sold}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">₹{m.revenue.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-500">₹{m.cogs.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-600">₹{m.profit.toFixed(2)}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                          {m.margin_pct}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Batch Number</th>
                  <th className="py-3 px-3">Medicine Name</th>
                  <th className="py-3 px-3 text-center">Sold Units</th>
                  <th className="py-3 px-3 text-right">Revenue (₹)</th>
                  <th className="py-3 px-3 text-right">COGS (₹)</th>
                  <th className="py-3 px-4 text-right">Batch Profit (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {loading ? (
                  <tr><td colSpan="6" className="text-center py-10 text-slate-400">Calculating batch metrics...</td></tr>
                ) : !pnlData?.profit_by_batch || pnlData.profit_by_batch.length === 0 ? (
                  <tr><td colSpan="6" className="text-center py-10 text-slate-400">No batch sales recorded during this date window.</td></tr>
                ) : (
                  pnlData.profit_by_batch.map((b, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{b.batch_no || '—'}</td>
                      <td className="py-3 px-3 font-semibold text-slate-900">{b.medicine_name || b.medicine_batch}</td>
                      <td className="py-3 px-3 text-center font-mono">{b.quantity_sold ?? '—'}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">₹{Number(b.revenue || 0).toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-500">₹{Number(b.cogs || 0).toFixed(2)}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600">₹{Number(b.profit || 0).toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
