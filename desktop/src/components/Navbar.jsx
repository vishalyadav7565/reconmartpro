import React, { useState, useEffect } from 'react';
import { 
  Wifi, Activity, Clock, ShoppingCart, Plus, 
  Menu, ShieldCheck, Database, Bell, AlertTriangle, Truck
} from 'lucide-react';
import { api } from '../services/api';

export default function Navbar({ isCollapsed, setIsCollapsed, setActiveTab, currentUser, storeProfile, lowStockItems = [] }) {
  const [networkInfo, setNetworkInfo] = useState(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);

  useEffect(() => {
    checkServer();
    const interval = setInterval(checkServer, 15000);
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
    };
  }, []);

  const checkServer = async () => {
    try {
      const net = await api.getNetworkInfo();
      setNetworkInfo(net);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-20 shadow-sm">
      {/* Left: Sidebar Toggle & Page Breadcrumb */}
      <div className="flex items-center space-x-4">
        {isCollapsed && (
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="hidden sm:flex items-center space-x-2 text-xs font-semibold text-slate-500">
          <span className="text-slate-400">{storeProfile?.store_name || 'Main Terminal'}</span>
          <span>/</span>
          <span className="text-blue-700 font-bold">{currentUser?.full_name || currentUser?.username || 'Counter 1'}</span>
        </div>
      </div>

      {/* Right: Quick Actions, Clock, Wi-Fi Host IP */}
      <div className="flex items-center space-x-4">
        {/* Quick Action Buttons */}
        <div className="hidden md:flex items-center space-x-2">
          <button
            onClick={() => setActiveTab('pos')}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center space-x-1.5 shadow-sm transition-all"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>New Bill (F2)</span>
          </button>

          <button
            onClick={() => setActiveTab('purchases')}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center space-x-1.5 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Purchase</span>
          </button>
        </div>

        {/* Low Stock Notification Bell */}
        <div className="relative">
          <button
            onClick={() => setShowAlertsDropdown((v) => !v)}
            className={`relative p-2 rounded-xl border transition-all flex items-center space-x-1.5 text-xs font-bold ${
              lowStockItems.length > 0
                ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
            }`}
            title="Before-Stock-Empty Alerts"
          >
            <Bell className={`w-4 h-4 ${lowStockItems.length > 0 ? 'text-amber-600 animate-bounce' : ''}`} />
            {lowStockItems.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                {lowStockItems.length}
              </span>
            )}
          </button>

          {showAlertsDropdown && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-extrabold text-amber-950">Low Stock Alerts ({lowStockItems.length})</span>
                </div>
                <button
                  onClick={() => {
                    setShowAlertsDropdown(false);
                    setActiveTab('purchases');
                  }}
                  className="text-[11px] font-bold text-blue-600 hover:underline flex items-center space-x-1"
                >
                  <Truck className="w-3 h-3" />
                  <span>Reorder</span>
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {lowStockItems.length === 0 ? (
                  <div className="p-4 text-xs text-slate-500 text-center">All medicines are sufficiently stocked.</div>
                ) : (
                  lowStockItems.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => {
                        setShowAlertsDropdown(false);
                        setActiveTab('dashboard');
                      }}
                      className="px-4 py-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{m.name}</div>
                        <div className="text-[10px] text-slate-500">
                          Min alert: {m.min_stock_alert} units {m.rack_location ? `• Rack ${m.rack_location}` : ''}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                        (m.total_loose_units || 0) <= 0
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {(m.total_loose_units || 0) <= 0 ? 'EMPTY' : `${m.total_loose_units} left`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Clock */}
        <div className="hidden lg:flex items-center space-x-2 text-xs font-mono text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        </div>

        {/* Local Wi-Fi Server Indicator */}
        <div 
          onClick={() => setActiveTab('sync')}
          className="flex items-center space-x-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl cursor-pointer hover:bg-emerald-100 transition-colors"
          title="Click to view Mobile Wi-Fi Sync"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <Wifi className="w-3.5 h-3.5 text-emerald-700" />
          <span className="font-mono text-xs font-bold text-emerald-800">
            {networkInfo ? `${networkInfo.local_ip}:${networkInfo.port}` : 'Local Server'}
          </span>
        </div>
      </div>
    </header>
  );
}
