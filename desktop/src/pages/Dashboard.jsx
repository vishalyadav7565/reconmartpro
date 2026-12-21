import React, { useState, useEffect, useRef } from 'react';
import { 
  TrendingUp, ShoppingCart, DollarSign, Package, AlertTriangle, 
  Clock, ShieldX, ArrowDownRight, Layers, ArrowUpRight, FileText, CheckCircle, Truck
} from 'lucide-react';
import { api } from '../services/api';

export default function Dashboard({ setActiveTab }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const lowStockSectionRef = useRef(null);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 font-medium text-sm">
        Loading live pharmacy master ledger...
      </div>
    );
  }

  const today = data?.today || {
    total_sales: 0, today_purchases: 0, total_cogs: 0,
    gross_profit: 0, expenses: 0, net_profit: 0, invoice_count: 0
  };
  const inv = data?.inventory || {
    total_medicines: 0, stock_value_cost: 0, stock_value_mrp: 0,
    low_stock_count: 0, out_of_stock_count: 0, near_expiry_count: 0, expired_count: 0
  };
  const lowStockItems = data?.low_stock_items || [];
  const chart = data?.chart_data || [];
  const recent = data?.recent_invoices || [];

  return (
    <div className="space-y-6 p-6">
      {/* Low Stock Early Warning Banner on Dashboard Screen */}
      {lowStockItems.length > 0 && (
        <div className="bg-gradient-to-r from-amber-50 to-rose-50 border border-amber-300 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                Before Stock Empty Alert: {inv.low_stock_count} Medicine{inv.low_stock_count > 1 ? 's' : ''} Running Low
                {inv.out_of_stock_count > 0 ? ` (${inv.out_of_stock_count} Empty)` : ''}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {lowStockItems.slice(0, 3).map((m) => `${m.name} (${m.total_loose_units} left)`).join(' • ')}
                {lowStockItems.length > 3 ? ` • +${lowStockItems.length - 3} more` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <button
              onClick={() => lowStockSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="px-3 py-2 bg-white border border-amber-300 text-amber-900 rounded-xl text-xs font-bold hover:bg-amber-100"
            >
              View Low Stock List
            </button>
            <button
              onClick={() => setActiveTab('purchases')}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Order Stock</span>
            </button>
          </div>
        </div>
      )}
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Pharmacy Executive Dashboard</h1>
          <p className="text-xs text-slate-500 mt-1">
            Real-time financial turnover, stock valuation, and regulatory expiry metrics.
          </p>
        </div>
        <button
          onClick={() => setActiveTab('pos')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 flex items-center space-x-2 transition-all self-start sm:self-auto"
        >
          <ShoppingCart className="w-4 h-4" />
          <span>Launch POS Counter (F2)</span>
        </button>
      </div>

      {/* Row 1: Today's Financial Health KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Sales */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-2">
            <span>TODAY'S TOTAL SALES</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            ₹{today.total_sales.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center space-x-1">
            <span className="font-bold text-blue-600">{today.invoice_count} bills</span>
            <span>dispensed today</span>
          </div>
        </div>

        {/* Today's Gross Profit */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-2">
            <span>GROSS PROFIT (BATCH COGS)</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 font-mono">
            ₹{today.gross_profit.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cost of goods: <span className="font-mono font-medium">₹{today.total_cogs.toFixed(2)}</span>
          </div>
        </div>

        {/* Today's Operating Expenses & Net Profit */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-2">
            <span>NET PROFIT (AFTER EXPENSES)</span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-teal-700 font-mono">
            ₹{today.net_profit.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Expenses today: <span className="font-mono text-rose-600">₹{today.expenses.toFixed(2)}</span>
          </div>
        </div>

        {/* Today's Purchases */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold mb-2">
            <span>TODAY'S PURCHASES</span>
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-800 font-mono">
            ₹{today.today_purchases.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Supplier stock received
          </div>
        </div>
      </div>

      {/* Row 2: Inventory Valuation & Critical Alerts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Stock Value */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-bold text-slate-500">TOTAL STOCK VALUE</div>
          <div className="text-xl font-bold text-slate-900 font-mono mt-1">
            ₹{inv.stock_value_cost.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Retail MRP Value: <span className="font-mono font-bold text-emerald-600">₹{inv.stock_value_mrp.toFixed(2)}</span>
          </div>
        </div>

        {/* Low Stock Medicines */}
        <div 
          onClick={() => lowStockSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="bg-white border border-amber-200 rounded-2xl p-4 shadow-sm cursor-pointer hover:border-amber-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">LOW STOCK ITEMS</span>
            <span className="p-1 rounded-md bg-amber-50 text-amber-600"><AlertTriangle className="w-3.5 h-3.5" /></span>
          </div>
          <div className="text-xl font-bold text-amber-600 font-mono mt-1">
            {inv.low_stock_count} Medicines
          </div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">
            {inv.out_of_stock_count > 0 ? `${inv.out_of_stock_count} empty • ` : ''}Before stock empty alert
          </div>
        </div>

        {/* Near Expiry (<90 days) */}
        <div 
          onClick={() => setActiveTab('expiry')}
          className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm cursor-pointer hover:border-amber-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">NEAR EXPIRY (&lt;90 DAYS)</span>
            <span className="p-1 rounded-md bg-yellow-50 text-yellow-600"><Clock className="w-3.5 h-3.5" /></span>
          </div>
          <div className="text-xl font-bold text-yellow-700 font-mono mt-1">
            {inv.near_expiry_count} Batches
          </div>
          <div className="text-[11px] text-slate-500 mt-1">FEFO priority dispensing</div>
        </div>

        {/* Expired Stock */}
        <div 
          onClick={() => setActiveTab('expiry')}
          className="bg-white border border-rose-200 rounded-2xl p-4 shadow-sm bg-rose-50/20 cursor-pointer hover:border-rose-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800">EXPIRED BATCHES</span>
            <span className="p-1 rounded-md bg-rose-100 text-rose-600"><ShieldX className="w-3.5 h-3.5" /></span>
          </div>
          <div className="text-xl font-bold text-rose-600 font-mono mt-1">
            {inv.expired_count} Batches
          </div>
          <div className="text-[11px] text-rose-700 font-bold mt-1">Quarantine / Vendor return</div>
        </div>
      </div>

      {/* Row 3: 7-Day Performance Chart & Quick Recent Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sales & Profit Chart (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">7-Day Sales & Profit Trends</h3>
              <p className="text-[11px] text-slate-500">Daily turnover vs gross profit margin</p>
            </div>
            <div className="flex items-center space-x-3 text-xs">
              <span className="flex items-center space-x-1.5 text-slate-600 font-medium">
                <span className="w-3 h-3 rounded bg-blue-600" />
                <span>Sales (₹)</span>
              </span>
              <span className="flex items-center space-x-1.5 text-slate-600 font-medium">
                <span className="w-3 h-3 rounded bg-emerald-500" />
                <span>Profit (₹)</span>
              </span>
            </div>
          </div>

          {/* Bar Chart Visualization */}
          <div className="h-56 flex items-end justify-between pt-6 px-2 gap-2">
            {chart.map((day, idx) => {
              const maxVal = Math.max(...chart.map(c => Math.max(c.sales, 100)), 500);
              const salesHeight = Math.max(10, Math.min(180, (day.sales / maxVal) * 180));
              const profitHeight = Math.max(6, Math.min(180, (day.profit / maxVal) * 180));

              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="w-full flex items-end justify-center space-x-1 h-44">
                    <div 
                      style={{ height: `${salesHeight}px` }} 
                      className="w-1/2 bg-blue-600 rounded-t-md hover:bg-blue-700 transition-all relative group-hover:scale-105"
                      title={`Sales: ₹${day.sales}`}
                    />
                    <div 
                      style={{ height: `${profitHeight}px` }} 
                      className="w-1/2 bg-emerald-500 rounded-t-md hover:bg-emerald-600 transition-all relative group-hover:scale-105"
                      title={`Profit: ₹${day.profit}`}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-slate-500">{day.date}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Transactions (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-slate-900">Recent Invoices</h3>
            <button
              onClick={() => setActiveTab('pos')}
              className="text-xs text-blue-600 font-bold hover:underline"
            >
              View All Bills
            </button>
          </div>

          <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
            {recent.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No sales recorded yet today.</p>
            ) : (
              recent.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-mono font-bold text-blue-700">{inv.invoice_no}</div>
                    <div className="text-[11px] text-slate-500">{inv.customer_name} • {inv.payment_mode}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-extrabold text-slate-900">₹{inv.grand_total.toFixed(2)}</div>
                    <div className="text-[10px] font-mono text-emerald-600 font-bold">+₹{inv.total_profit.toFixed(2)} profit</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Before Stock Empty — Low Stock & Reorder Alert List */}
      <div
        ref={lowStockSectionRef}
        className="bg-white border border-amber-200 rounded-2xl p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                Before Stock Empty — Low Stock &amp; Reorder Alerts ({inv.low_stock_count})
              </h3>
              <p className="text-[11px] text-slate-500">
                Medicines at or below minimum stock alert threshold so you can reorder before stock hits 0.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('purchases')}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 self-start sm:self-auto"
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Create Purchase Order</span>
          </button>
        </div>

        {lowStockItems.length === 0 ? (
          <div className="py-6 text-center text-xs text-emerald-700 font-semibold flex items-center justify-center space-x-2 bg-emerald-50/60 rounded-xl">
            <CheckCircle className="w-4 h-4" />
            <span>All active medicines are stocked above minimum alert levels.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] text-slate-500 uppercase">
                  <th className="py-2 pr-3 font-bold">Medicine</th>
                  <th className="py-2 px-3 font-bold">Rack</th>
                  <th className="py-2 px-3 font-bold">Available Stock</th>
                  <th className="py-2 px-3 font-bold">Min Alert Level</th>
                  <th className="py-2 px-3 font-bold">Status</th>
                  <th className="py-2 pl-3 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockItems.map((m) => (
                  <tr key={m.id} className="hover:bg-amber-50/40">
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900">{m.name}</div>
                      <div className="text-[11px] text-slate-500">{m.generic_name || m.brand || 'General'}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{m.rack_location || '-'}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {m.total_strips} strips, {m.remaining_loose} loose ({m.total_loose_units} units)
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{m.min_stock_alert} units</td>
                    <td className="py-2.5 px-3">
                      {m.stock_status === 'OUT_OF_STOCK' ? (
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-extrabold text-[10px]">
                          OUT OF STOCK
                        </span>
                      ) : m.stock_status === 'CRITICAL_LOW' ? (
                        <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-800 font-extrabold text-[10px]">
                          CRITICAL LOW
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-extrabold text-[10px]">
                          LOW STOCK
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        onClick={() => setActiveTab('purchases')}
                        className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-[11px] font-bold"
                      >
                        + Reorder
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
