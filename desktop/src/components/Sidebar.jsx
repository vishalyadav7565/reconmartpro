import React from 'react';
import { 
  LayoutDashboard, ShoppingCart, RotateCcw, Pill, Layers, 
  Truck, AlertTriangle, TrendingUp, Receipt, ShieldAlert, 
  Users, Smartphone, UserCheck, Database, ChevronLeft, ChevronRight,
  LogOut, Shield, Megaphone, Stethoscope
} from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, isCollapsed, setIsCollapsed, alertCount, currentUser, onLogout, storeProfile }) {
  const storeName = storeProfile?.store_name || 'Medical Store';
  const storeTagline = storeProfile?.tagline || 'Enterprise Medical Store';
  const navigation = [
    {
      group: 'COUNTER OPERATIONS',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'pos', label: 'POS Billing', icon: ShoppingCart, hotkey: 'F2' },
        { id: 'sales-returns', label: 'Sales Returns', icon: RotateCcw },
      ]
    },
    {
      group: 'INVENTORY & SUPPLY',
      items: [
        { id: 'medicines', label: 'Medicines Catalogue', icon: Pill },
        { id: 'batches', label: 'Batches & Valuation', icon: Layers },
        { id: 'purchases', label: 'Purchases & Suppliers', icon: Truck },
        { id: 'expiry', label: 'Expiry Watchtower', icon: AlertTriangle, badge: alertCount },
      ]
    },
    {
      group: 'FINANCIALS & AUDIT',
      items: [
        { id: 'pnl', label: 'Profit & Loss (P&L)', icon: TrendingUp },
        { id: 'expenses', label: 'Store Expenses', icon: Receipt },
        { id: 'schedule', label: 'Schedule H/H1 Register', icon: ShieldAlert },
        { id: 'doctors', label: 'Doctor Master', icon: Stethoscope },
        { id: 'contacts', label: 'Customers & Ledgers', icon: Users },
      ]
    },
    {
      group: 'SYSTEM & SYNC',
      items: [
        { id: 'sync', label: 'Mobile Wi-Fi Sync', icon: Smartphone, pulse: true },
        { id: 'users', label: 'Staff & Audit Logs', icon: UserCheck },
        { id: 'backup', label: 'Backup & Restore', icon: Database },
      ]
    },
    {
      group: 'STORE TOOLS',
      items: [
        { id: 'promotion-flyer', label: 'Promotional Flyer', icon: Megaphone },
      ]
    }
  ];

  return (
    <aside 
      className={`bg-white border-r border-slate-200 flex flex-col transition-all duration-300 select-none z-30 shadow-sm ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100 bg-slate-50/50">
        {!isCollapsed && (
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20">
              <Pill className="w-5 h-5 text-white stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-sm tracking-tight text-slate-900 truncate max-w-[130px]" title={storeName}>
                  {storeName}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-100 text-blue-800 shrink-0">ERP</span>
              </div>
              <p className="text-[10px] text-slate-500 font-medium truncate max-w-[165px]" title={storeTagline}>{storeTagline}</p>
            </div>
          </div>
        )}

        {isCollapsed && (
          <div className="w-10 h-10 mx-auto rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20">
            <Pill className="w-5 h-5 text-white stroke-[2.5]" />
          </div>
        )}

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors ${
            isCollapsed ? 'hidden' : 'block'
          }`}
          title="Toggle Sidebar"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Nav Items */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {navigation.map((section, idx) => (
          <div key={idx} className="space-y-1">
            {!isCollapsed && (
              <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                {section.group}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  title={isCollapsed ? item.label : undefined}
                  className={`w-full flex items-center rounded-xl text-xs font-semibold transition-all group relative ${
                    isCollapsed ? 'justify-center p-3' : 'justify-between px-3 py-2.5'
                  } ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-blue-600'}`} />
                    {!isCollapsed && <span>{item.label}</span>}
                  </div>

                  {!isCollapsed && (
                    <div className="flex items-center space-x-1.5">
                      {item.hotkey && (
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          isActive ? 'bg-blue-700 text-blue-100' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {item.hotkey}
                        </span>
                      )}
                      {item.badge > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                          {item.badge}
                        </span>
                      )}
                      {item.pulse && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      )}
                    </div>
                  )}

                  {isCollapsed && item.badge > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* User Profile / Role Card */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/60">
        {!isCollapsed ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs flex-shrink-0">
                {currentUser?.full_name ? currentUser.full_name[0].toUpperCase() : 'U'}
              </div>
              <div className="truncate">
                <div className="text-xs font-bold text-slate-800 truncate">
                  {currentUser?.full_name || 'Admin User'}
                </div>
                <div className="text-[10px] font-semibold text-blue-600 flex items-center space-x-1">
                  <Shield className="w-3 h-3" />
                  <span>{currentUser?.role || 'OWNER'}</span>
                </div>
              </div>
            </div>
            <button
              onClick={onLogout}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setIsCollapsed(false)}
            className="w-full flex justify-center py-2 text-slate-400 hover:text-slate-600"
            title="Expand Sidebar"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </aside>
  );
}
