import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import PosBilling from './pages/PosBilling';
import Medicines from './pages/Medicines';
import Batches from './pages/Batches';
import Purchases from './pages/Purchases';
import ExpiryWatchtower from './pages/ExpiryWatchtower';
import ProfitAndLoss from './pages/ProfitAndLoss';
import Expenses from './pages/Expenses';
import ScheduleRegister from './pages/ScheduleRegister';
import CustomersSuppliers from './pages/CustomersSuppliers';
import UsersAudit from './pages/UsersAudit';
import BackupRestore from './pages/BackupRestore';
import MobileSyncHub from './pages/MobileSyncHub';
import PromotionFlyer from './pages/PromotionFlyer';
import Doctors from './pages/Doctors';
import { api } from './services/api';
import { Pill, Lock, User, Building2, ShieldCheck, AlertCircle, AlertTriangle, X, Truck } from 'lucide-react';

function getOrCreateDesktopDeviceId() {
  const key = 'pharmacare_desktop_device_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = 'DESK-' + (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    localStorage.setItem(key, id);
  }
  return id;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [stockAlertToast, setStockAlertToast] = useState(null);
  const notifiedStockKeysRef = useRef(new Set());

  // Store Profile & Auth State
  const [deviceId] = useState(() => getOrCreateDesktopDeviceId());
  const [storeProfile, setStoreProfile] = useState({
    store_name: 'Medical Store ERP',
    tagline: 'Licensed Pharmacy & Retail Drug Store',
    is_registered: false,
  });
  const [authMode, setAuthMode] = useState('loading'); // 'loading', 'register', 'login'
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Login Form State
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Medical Store Registration Form State
  const [regForm, setRegForm] = useState({
    store_name: '',
    tagline: 'Licensed Pharmacy & Retail Drug Store',
    owner_name: '',
    phone: '',
    email: '',
    gstin: '',
    dl_number: '',
    address: '',
    username: 'admin',
    password: '',
    confirm_password: '',
  });
  const [regError, setRegError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  useEffect(() => {
    initializeAuthAndStore();
  }, []);

  useEffect(() => {
    document.title = storeProfile?.store_name || 'Medical Store ERP';
  }, [storeProfile]);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadAlertCount();
    const alertTimer = setInterval(loadAlertCount, 25000);
    const sessionTimer = setInterval(verifyActiveSession, 20000);
    return () => {
      clearInterval(alertTimer);
      clearInterval(sessionTimer);
    };
  }, [isAuthenticated]);

  const initializeAuthAndStore = async () => {
    try {
      const storeRes = await api.getStoreProfile();
      if (storeRes?.store) {
        setStoreProfile(storeRes.store);
      }

      const savedToken = localStorage.getItem('pharmacare_auth_token');
      if (savedToken) {
        const sess = await api.checkSession(savedToken, deviceId);
        if (sess?.valid && sess?.user) {
          setCurrentUser(sess.user);
          if (sess.store) setStoreProfile(sess.store);
          setIsAuthenticated(true);
          setAuthMode('login');
          return;
        }
        localStorage.removeItem('pharmacare_auth_token');
      }

      setAuthMode(storeRes?.is_registered ? 'login' : 'register');
    } catch (err) {
      console.error('Initialization error:', err);
      setAuthMode('login');
    }
  };

  const verifyActiveSession = async () => {
    const token = localStorage.getItem('pharmacare_auth_token');
    if (!token) {
      setIsAuthenticated(false);
      setCurrentUser(null);
      return;
    }
    try {
      const sess = await api.checkSession(token, deviceId);
      if (!sess?.valid) {
        localStorage.removeItem('pharmacare_auth_token');
        setIsAuthenticated(false);
        setCurrentUser(null);
        setLoginError('Session ended or unlocked by administrator. Please sign in again.');
      } else if (sess.store) {
        setStoreProfile(sess.store);
      }
    } catch (_) {
      // Ignore transient network hiccup
    }
  };

  const triggerDesktopStockNotification = async (storeName, items) => {
    if (!items || items.length === 0) return;
    const emptyCount = items.filter((m) => (m.total_loose_units || 0) <= 0).length;
    const title = emptyCount > 0
      ? `${storeName || 'Medical Store'}: Stock Alert (${emptyCount} Empty, ${items.length} Low)`
      : `${storeName || 'Medical Store'}: Stock Running Low (${items.length} Items)`;
    const previewNames = items
      .slice(0, 3)
      .map((m) => `${m.name} (${m.total_loose_units || 0} left)`)
      .join(', ');
    const body = items.length > 3 ? `${previewNames} +${items.length - 3} more` : previewNames;

    try {
      if (window.electronAPI?.showNotification) {
        await window.electronAPI.showNotification(title, body);
      } else if (typeof Notification !== 'undefined') {
        if (Notification.permission === 'granted') {
          new Notification(title, { body });
        } else if (Notification.permission !== 'denied') {
          const perm = await Notification.requestPermission();
          if (perm === 'granted') new Notification(title, { body });
        }
      }
    } catch (_) {}
  };

  const loadAlertCount = async () => {
    try {
      const [expiring, lowStock] = await Promise.all([
        api.getExpiringSoon(60).catch(() => []),
        api.getLowStock().catch(() => []),
      ]);
      const lowList = Array.isArray(lowStock) ? lowStock : [];
      const expList = Array.isArray(expiring) ? expiring : [];
      setLowStockItems(lowList);
      setAlertCount(expList.length + lowList.length);

      const currentKeys = new Set(
        lowList.map((m) => `${m.id}:${(m.total_loose_units || 0) <= 0 ? 'empty' : 'low'}`)
      );

      // Clear keys that were restocked above threshold so future drops alert again
      for (const oldKey of Array.from(notifiedStockKeysRef.current)) {
        if (!currentKeys.has(oldKey)) {
          notifiedStockKeysRef.current.delete(oldKey);
        }
      }

      const newlyLow = lowList.filter((m) => {
        const key = `${m.id}:${(m.total_loose_units || 0) <= 0 ? 'empty' : 'low'}`;
        return !notifiedStockKeysRef.current.has(key);
      });

      if (newlyLow.length > 0) {
        newlyLow.forEach((m) => {
          const key = `${m.id}:${(m.total_loose_units || 0) <= 0 ? 'empty' : 'low'}`;
          notifiedStockKeysRef.current.add(key);
        });
        setStockAlertToast({
          items: newlyLow,
          totalLow: lowList.length,
        });
        triggerDesktopStockNotification(storeProfile?.store_name, newlyLow);
      }
    } catch (_) {}
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await api.login({
        username: loginUsername.trim(),
        password: loginPassword,
        device_id: deviceId,
        device_name: 'Desktop Terminal',
      });
      localStorage.setItem('pharmacare_auth_token', res.token);
      if (res.store) setStoreProfile(res.store);
      setCurrentUser(res.user);
      setIsAuthenticated(true);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err.message || 'Invalid username or password');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRegisterStore = async (e) => {
    e.preventDefault();
    setRegError('');
    if (!regForm.store_name.trim()) {
      setRegError('Medical Store Name is required.');
      return;
    }
    if (!regForm.username.trim() || regForm.username.trim().length < 3) {
      setRegError('Owner username must be at least 3 characters.');
      return;
    }
    if (!regForm.password || regForm.password.length < 4) {
      setRegError('Password must be at least 4 characters.');
      return;
    }
    if (regForm.password !== regForm.confirm_password) {
      setRegError('Passwords do not match.');
      return;
    }

    setIsRegistering(true);
    try {
      const res = await api.registerStore({
        store_name: regForm.store_name.trim(),
        tagline: regForm.tagline.trim() || 'Licensed Pharmacy & Retail Drug Store',
        owner_name: regForm.owner_name.trim(),
        phone: regForm.phone.trim(),
        email: regForm.email.trim(),
        gstin: regForm.gstin.trim(),
        dl_number: regForm.dl_number.trim(),
        address: regForm.address.trim(),
        username: regForm.username.trim(),
        password: regForm.password,
        device_id: deviceId,
        device_name: 'Desktop Master Terminal',
      });
      localStorage.setItem('pharmacare_auth_token', res.token);
      setStoreProfile(res.store);
      setCurrentUser(res.user);
      setIsAuthenticated(true);
    } catch (err) {
      setRegError(err.message || 'Store registration failed.');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleLogout = async () => {
    const token = localStorage.getItem('pharmacare_auth_token') || '';
    try {
      await api.logout({
        token,
        device_id: deviceId,
        username: currentUser?.username || '',
      });
    } catch (_) {}
    localStorage.removeItem('pharmacare_auth_token');
    setIsAuthenticated(false);
    setCurrentUser(null);
    setAuthMode(storeProfile?.is_registered ? 'login' : 'register');
  };

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="text-sm font-bold text-slate-500">Connecting to local pharmacy server...</div>
      </div>
    );
  }

  if (!isAuthenticated && authMode === 'register') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-8 shadow-xl space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">Register Your Medical Store</h2>
                <p className="text-xs text-slate-500 font-medium">
                  Your Medical Store Name becomes the software & invoice title • Single-device password protection
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Already Registered? Sign In
            </button>
          </div>

          {regError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{regError}</span>
            </div>
          )}

          <form onSubmit={handleRegisterStore} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Medical Store Name * (Software Name)</label>
                <input
                  type="text"
                  required
                  value={regForm.store_name}
                  onChange={(e) => setRegForm({ ...regForm, store_name: e.target.value })}
                  placeholder="e.g. Ganesh Medical Store"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">Owner / Chief Pharmacist Name</label>
                <input
                  type="text"
                  value={regForm.owner_name}
                  onChange={(e) => setRegForm({ ...regForm, owner_name: e.target.value })}
                  placeholder="e.g. Rajesh Gupta"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Phone</label>
                <input
                  type="text"
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">GSTIN</label>
                <input
                  type="text"
                  value={regForm.gstin}
                  onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value })}
                  placeholder="27AABCP1234F1Z8"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono uppercase outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">Drug License (DL) No</label>
                <input
                  type="text"
                  value={regForm.dl_number}
                  onChange={(e) => setRegForm({ ...regForm, dl_number: e.target.value })}
                  placeholder="20B/21B-..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono uppercase outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-700 font-bold block mb-1">Store Address</label>
              <input
                type="text"
                value={regForm.address}
                onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                placeholder="Shop No, Market Road, City"
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:bg-white focus:border-blue-500"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-slate-700 font-bold block mb-1">Owner Login Username *</label>
                <input
                  type="text"
                  required
                  value={regForm.username}
                  onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">Create Password *</label>
                <input
                  type="password"
                  required
                  value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  placeholder="Min 4 chars"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-700 font-bold block mb-1">Confirm Password *</label>
                <input
                  type="password"
                  required
                  value={regForm.confirm_password}
                  onChange={(e) => setRegForm({ ...regForm, confirm_password: e.target.value })}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-bold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isRegistering}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-blue-500/20 transition-all"
            >
              {isRegistering ? 'Registering Medical Store...' : 'Register Medical Store & Launch Software'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-8 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-blue-600 mx-auto flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
              <Pill className="w-8 h-8 stroke-[2.5]" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 tracking-tight">
              {storeProfile?.store_name || 'Medical Store ERP'}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              {storeProfile?.tagline || 'Licensed Pharmacy Management'} • Single-Device Login
            </p>
          </div>

          {loginError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 text-center">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
            <div>
              <label className="text-slate-700 font-bold block mb-1.5">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-700 font-bold block mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold outline-none focus:bg-white focus:border-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-blue-500/20 transition-all"
            >
              {isLoggingIn ? 'Verifying Device & Credentials...' : 'Sign In to Terminal'}
            </button>

            <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>1 Password = 1 Active Device</span>
              </span>
              {!storeProfile?.is_registered && (
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className="font-bold text-blue-600 hover:underline"
                >
                  Register Store
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-row overflow-x-hidden font-sans">
      {/* Collapsible ERP Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        alertCount={alertCount}
        currentUser={currentUser}
        onLogout={handleLogout}
        storeProfile={storeProfile}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <Navbar
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
          setActiveTab={setActiveTab}
          currentUser={currentUser}
          storeProfile={storeProfile}
          lowStockItems={lowStockItems}
        />

        {/* On-Screen Before-Stock-Empty Live Alert Banner */}
        {stockAlertToast && (
          <div className="mx-6 mt-4 p-3.5 bg-amber-50 border border-amber-300 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-amber-500 text-white rounded-xl shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="font-extrabold text-amber-950">
                  Stock Running Low Alert ({stockAlertToast.totalLow} medicine{stockAlertToast.totalLow > 1 ? 's' : ''} near/out of stock)
                </div>
                <div className="text-amber-800 mt-0.5">
                  {stockAlertToast.items.slice(0, 3).map((m) => `${m.name} (${m.total_loose_units || 0} units left)`).join(' • ')}
                  {stockAlertToast.items.length > 3 ? ` • +${stockAlertToast.items.length - 3} more` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center space-x-2 shrink-0">
              <button
                onClick={() => {
                  setActiveTab('dashboard');
                  setStockAlertToast(null);
                }}
                className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 rounded-lg text-[11px] font-bold hover:bg-amber-100"
              >
                Dashboard
              </button>
              <button
                onClick={() => {
                  setActiveTab('purchases');
                  setStockAlertToast(null);
                }}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-[11px] font-bold hover:bg-amber-700 flex items-center space-x-1"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Order Stock</span>
              </button>
              <button
                onClick={() => setStockAlertToast(null)}
                className="p-1.5 text-amber-700 hover:bg-amber-200/60 rounded-lg"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Page Router */}
        <main className="flex-1 pb-16 overflow-y-auto">
          {activeTab === 'dashboard' && <Dashboard setActiveTab={setActiveTab} />}
          {activeTab === 'pos' && <PosBilling onSaleComplete={loadAlertCount} />}
          {activeTab === 'sales-returns' && <PosBilling onSaleComplete={loadAlertCount} />}
          {activeTab === 'medicines' && <Medicines setActiveTab={setActiveTab} />}
          {activeTab === 'batches' && <Batches />}
          {activeTab === 'purchases' && <Purchases />}
          {activeTab === 'expiry' && <ExpiryWatchtower />}
          {activeTab === 'pnl' && <ProfitAndLoss />}
          {activeTab === 'expenses' && <Expenses />}
          {activeTab === 'schedule' && <ScheduleRegister />}
          {activeTab === 'doctors' && <Doctors />}
          {activeTab === 'contacts' && <CustomersSuppliers />}
          {activeTab === 'users' && (
            <UsersAudit
              storeProfile={storeProfile}
              onStoreUpdated={(updated) => setStoreProfile(updated)}
            />
          )}
          {activeTab === 'backup' && <BackupRestore />}
          {activeTab === 'sync' && <MobileSyncHub />}
          {activeTab === 'promotion-flyer' && <PromotionFlyer storeProfile={storeProfile} />}
        </main>

        {/* Footer */}
        <footer className="h-10 bg-white border-t border-slate-200 px-6 flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <div>{storeProfile?.store_name || 'Medical Store ERP'} • Commercial Pharmacy ERP</div>
          <div className="flex items-center space-x-3">
            <span>Device: {deviceId.slice(0, 12)}</span>
            <span>•</span>
            <span className="text-emerald-600 font-bold">100% Offline SQLite WAL Active</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
