import React, { useState, useEffect } from 'react';
import { 
  UserCheck, Shield, Plus, Building2, 
  Key, Lock, Unlock, CheckCircle, X, ShieldAlert, Clock
} from 'lucide-react';
import { api } from '../services/api';

export default function UsersAudit({ storeProfile, onStoreUpdated }) {
  const [activeTab, setActiveTab] = useState('users'); // 'users', 'audit_logs', 'store_profile'
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Store Edit Form
  const [storeForm, setStoreForm] = useState({
    store_name: storeProfile?.store_name || '',
    tagline: storeProfile?.tagline || 'Licensed Pharmacy & Retail Drug Store',
    owner_name: storeProfile?.owner_name || '',
    phone: storeProfile?.phone || '',
    email: storeProfile?.email || '',
    gstin: storeProfile?.gstin || '',
    dl_number: storeProfile?.dl_number || '',
    address: storeProfile?.address || '',
  });

  useEffect(() => {
    if (storeProfile) {
      setStoreForm({
        store_name: storeProfile.store_name || '',
        tagline: storeProfile.tagline || 'Licensed Pharmacy & Retail Drug Store',
        owner_name: storeProfile.owner_name || '',
        phone: storeProfile.phone || '',
        email: storeProfile.email || '',
        gstin: storeProfile.gstin || '',
        dl_number: storeProfile.dl_number || '',
        address: storeProfile.address || '',
      });
    }
  }, [storeProfile]);

  // Modals & Forms
  const [showAddModal, setShowAddModal] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    full_name: '',
    role: 'STAFF',
    password: '',
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [uList, aList] = await Promise.all([
        api.getUsers(),
        api.getAuditLogs(100)
      ]);
      setUsers(uList);
      setAuditLogs(aList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!userForm.username || !userForm.password) {
      setErrorMsg('Username and password are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      await api.createUser(userForm);
      setSuccessMsg(`User '${userForm.username}' created successfully!`);
      setShowAddModal(false);
      setUserForm({ username: '', full_name: '', role: 'STAFF', password: '' });
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error creating user');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleUserActive = async (user) => {
    try {
      await api.updateUser(user.id, { is_active: !user.is_active });
      setSuccessMsg(`User '${user.username}' status updated.`);
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error updating user');
    }
  };

  const handleForceLogout = async (user) => {
    try {
      setErrorMsg('');
      await api.forceLogoutUser(user.id);
      setSuccessMsg(`Device lock released for '${user.username}'. They can now sign in on a new device.`);
      loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error releasing device session');
    }
  };

  const handleSaveStoreProfile = async (e) => {
    e.preventDefault();
    if (!storeForm.store_name.trim()) {
      setErrorMsg('Medical Store Name is required.');
      return;
    }
    try {
      setIsSubmitting(true);
      setErrorMsg('');
      const res = await api.updateStoreProfile(storeForm);
      if (onStoreUpdated && res.store) {
        onStoreUpdated(res.store);
      }
      setSuccessMsg(`Software & store name updated to '${res.store.store_name}'!`);
    } catch (err) {
      setErrorMsg(err.message || 'Error updating store profile');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
            <UserCheck className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Staff Permissions & Security Audit Logs</h1>
            <p className="text-xs text-slate-500 font-medium">Role-Based Access Control (Owner vs Staff) • Immutable System Audit Trail</p>
          </div>
        </div>

        {activeTab === 'users' && (
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Create New User</span>
          </button>
        )}
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold w-fit">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'users' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>User Accounts ({users.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('audit_logs')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'audit_logs' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>System Audit Trail ({auditLogs.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('store_profile')}
          className={`px-4 py-2 rounded-lg transition-all flex items-center space-x-2 ${
            activeTab === 'store_profile' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Medical Store & Software Name</span>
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

      {/* TAB 1: USER ACCOUNTS */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Account Status</th>
                  <th className="py-3 px-3">Active Device Lock</th>
                  <th className="py-3 px-3">Last Login</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{u.full_name || u.username}</div>
                      <div className="text-[11px] text-slate-400 font-mono">@{u.username}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        u.role === 'OWNER'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-blue-100 text-blue-800 border border-blue-200'
                      }`}>
                        {u.role === 'OWNER' ? 'Owner / Administrator' : 'Staff / Pharmacist'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex items-center space-x-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${u.is_active ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                        <span>{u.is_active ? 'Active' : 'Disabled'}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {u.is_logged_in ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          <Lock className="w-3 h-3" />
                          <span>{u.active_device_name || u.active_device_id}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not logged in</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                      {(u.last_login_at || u.last_login) ? new Date(u.last_login_at || u.last_login).toLocaleString() : 'Never logged in'}
                    </td>
                    <td className="py-3 px-4 text-center space-x-2">
                      {u.is_logged_in && (
                        <button
                          onClick={() => handleForceLogout(u)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 transition-all inline-flex items-center space-x-1"
                          title="Unlock device session so user can log in on another device"
                        >
                          <Unlock className="w-3 h-3" />
                          <span>Unlock</span>
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleUserActive(u)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                          u.is_active
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: AUDIT LOGS */}
      {activeTab === 'audit_logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-3">User</th>
                  <th className="py-3 px-3">Action</th>
                  <th className="py-3 px-3">Entity Type</th>
                  <th className="py-3 px-3">Entity ID</th>
                  <th className="py-3 px-3">Device / IP</th>
                  <th className="py-3 px-4">Audit Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {auditLogs.length === 0 ? (
                  <tr><td colSpan="7" className="text-center py-10 text-slate-400">No audit records found.</td></tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {(log.timestamp || log.created_at) ? new Date(log.timestamp || log.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' }) : '—'}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900">{log.username || (log.user_id ? `User #${log.user_id}` : 'System')}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-blue-700">{log.entity_type}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{log.entity_id || '—'}</td>
                      <td className="py-3 px-3 font-mono text-slate-500 text-[11px]">{log.ip_address || 'DESKTOP'}</td>
                      <td className="py-3 px-4 text-slate-600 text-[11px] max-w-xs truncate" title={log.details}>
                        {log.details || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: MEDICAL STORE PROFILE & SOFTWARE NAME */}
      {activeTab === 'store_profile' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 max-w-2xl">
          <h3 className="font-extrabold text-slate-900 text-base mb-1">Medical Store Registration & Software Name</h3>
          <p className="text-xs text-slate-500 mb-5">
            Changing your Medical Store Name updates the software title, sidebar, mobile app header, and printed thermal/A4 invoices.
          </p>
          <form onSubmit={handleSaveStoreProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Medical Store Name *</label>
                <input
                  type="text"
                  required
                  value={storeForm.store_name}
                  onChange={(e) => setStoreForm({ ...storeForm, store_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-bold"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Owner Name</label>
                <input
                  type="text"
                  value={storeForm.owner_name}
                  onChange={(e) => setStoreForm({ ...storeForm, owner_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Phone</label>
                <input
                  type="text"
                  value={storeForm.phone}
                  onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold block mb-1">GSTIN</label>
                <input
                  type="text"
                  value={storeForm.gstin}
                  onChange={(e) => setStoreForm({ ...storeForm, gstin: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Drug License (DL) No</label>
                <input
                  type="text"
                  value={storeForm.dl_number}
                  onChange={(e) => setStoreForm({ ...storeForm, dl_number: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono uppercase"
                />
              </div>
            </div>
            <div>
              <label className="text-slate-600 font-semibold block mb-1">Store Address</label>
              <input
                type="text"
                value={storeForm.address}
                onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-sm"
            >
              {isSubmitting ? 'Saving...' : 'Save Medical Store & Software Name'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: ADD USER */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-lg">Create System User</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600 font-semibold block mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Patel"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Username *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. ramesh_pharmacy"
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Password *</label>
                <input
                  type="password"
                  required
                  placeholder="Secure password..."
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="text-slate-600 font-semibold block mb-1">Role & Authority</label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-medium"
                >
                  <option value="STAFF">Staff (POS Counter, Stock Lookup)</option>
                  <option value="OWNER">Owner (Full Access, Financials, Purchases, User Mgmt)</option>
                </select>
              </div>

              <div className="pt-3 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-500/20"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
