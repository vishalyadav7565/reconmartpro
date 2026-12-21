import React, { useState, useEffect } from 'react';
import { BarChart3, TrendingUp, DollarSign, Receipt, Percent, FileCheck } from 'lucide-react';
import { api } from '../services/api';

export default function Reports() {
  const [dashboard, setDashboard] = useState(null);
  const [gstSummary, setGstSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReports();
  }, []);

  const loadReports = async () => {
    try {
      setLoading(true);
      const [dash, gst] = await Promise.all([
        api.getDashboard(),
        api.getGstSummary()
      ]);
      setDashboard(dash);
      setGstSummary(gst);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-400">Loading pharmacy financial ledger...</div>;
  }

  const today = dashboard?.today || { total_sales: 0, total_profit: 0, invoice_count: 0 };
  const month = dashboard?.this_month || { total_sales: 0, total_profit: 0, invoice_count: 0 };
  const profitMarginToday = today.net_sales_before_tax > 0
    ? ((today.total_profit / today.net_sales_before_tax) * 100).toFixed(1)
    : '0';
  const profitMarginMonth = month.net_sales_before_tax > 0
    ? ((month.total_profit / month.net_sales_before_tax) * 100).toFixed(1)
    : '0';

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center space-x-2">
          <BarChart3 className="w-6 h-6 text-emerald-400" />
          <span>Financial Analytics & GST Ledger</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Complete revenue accounting, profit calculation snapshot, and GST tax filing summary.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>Today's Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">₹{today.total_sales.toFixed(2)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{today.invoice_count} Invoices generated</div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>Today's Gross Profit (ex GST)</span>
            <TrendingUp className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono">₹{today.total_profit.toFixed(2)}</div>
          <div className="text-[11px] text-emerald-400/80 mt-1">{profitMarginToday}% Margin</div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>Monthly Revenue (MTD)</span>
            <Receipt className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-extrabold text-white font-mono">₹{month.total_sales.toFixed(2)}</div>
          <div className="text-[11px] text-slate-400 mt-1">{month.invoice_count} Bills this month</div>
        </div>

        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs font-semibold mb-2">
            <span>Monthly Profit (MTD)</span>
            <Percent className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-400 font-mono">₹{month.total_profit.toFixed(2)}</div>
          <div className="text-[11px] text-teal-400 mt-1">{profitMarginMonth}% Net Profit Margin</div>
        </div>
      </div>

      {/* GST Breakdown Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-white flex items-center space-x-2">
            <FileCheck className="w-5 h-5 text-emerald-400" />
            <span>GST Tax Filing Summary</span>
          </h3>
          <span className="text-xs text-slate-400">CGST (50%) + SGST (50%) Retail Structure</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">GST Slab Rate</th>
                <th className="py-3 px-4 text-right">Taxable Turnover</th>
                <th className="py-3 px-4 text-right">CGST</th>
                <th className="py-3 px-4 text-right">SGST</th>
                <th className="py-3 px-4 text-right">Total GST Collected</th>
                <th className="py-3 px-4 text-right">Gross Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50 font-mono">
              {gstSummary?.slabs?.map((s) => (
                <tr key={s.gst_rate} className="hover:bg-slate-750">
                  <td className="py-3 px-4 font-bold text-white">{s.gst_rate}% GST</td>
                  <td className="py-3 px-4 text-right text-slate-300">₹{s.taxable_value.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-slate-300">₹{s.cgst.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right text-slate-300">₹{s.sgst.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right font-bold text-emerald-400">₹{s.total_gst.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right font-bold text-white">₹{s.gross_amount.toFixed(2)}</td>
                </tr>
              ))}
              <tr className="bg-slate-900/60 font-bold border-t-2 border-slate-700">
                <td className="py-3 px-4 text-white">TOTALS</td>
                <td className="py-3 px-4 text-right text-slate-200">
                  ₹{gstSummary ? (gstSummary.total_sales - gstSummary.total_tax_collected).toFixed(2) : '0.00'}
                </td>
                <td className="py-3 px-4 text-right text-slate-200">
                  ₹{gstSummary ? (gstSummary.total_tax_collected / 2).toFixed(2) : '0.00'}
                </td>
                <td className="py-3 px-4 text-right text-slate-200">
                  ₹{gstSummary ? (gstSummary.total_tax_collected / 2).toFixed(2) : '0.00'}
                </td>
                <td className="py-3 px-4 text-right text-emerald-400">
                  ₹{gstSummary?.total_tax_collected?.toFixed(2) || '0.00'}
                </td>
                <td className="py-3 px-4 text-right text-white">
                  ₹{gstSummary?.total_sales?.toFixed(2) || '0.00'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Invoices Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-4">
        <h3 className="font-bold text-base text-white">Recent Transactions</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4 text-right">Profit</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {dashboard?.recent_invoices?.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-750">
                  <td className="py-3 px-4 font-mono font-bold text-emerald-400">{inv.invoice_no}</td>
                  <td className="py-3 px-4 text-slate-400">{inv.created_at?.slice(0, 16).replace('T', ' ')}</td>
                  <td className="py-3 px-4 font-semibold text-white">{inv.customer_name}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-300 font-mono text-[10px]">
                      {inv.payment_mode}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px]">
                      {inv.source}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-teal-400 font-bold">₹{inv.total_profit.toFixed(2)}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-white">₹{inv.grand_total.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
