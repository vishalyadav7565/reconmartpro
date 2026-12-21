import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Edit3, Plus, RefreshCw, Search, Stethoscope, UserCheck, UserX, X } from 'lucide-react';
import { api } from '../services/api';

const emptyDoctor = {
  name: '',
  phone: '',
  clinic_name: '',
  reg_no: '',
  is_active: true,
};

export default function Doctors() {
  const [doctors, setDoctors] = useState([]);
  const [report, setReport] = useState([]);
  const [form, setForm] = useState(emptyDoctor);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadDoctors = async () => {
    try {
      setLoading(true);
      setError('');
      const [doctorRows, reportRows] = await Promise.all([
        api.getDoctors({ include_inactive: true }),
        api.getDoctorActivityReport(),
      ]);
      setDoctors(Array.isArray(doctorRows) ? doctorRows : []);
      setReport(Array.isArray(reportRows) ? reportRows : []);
    } catch (err) {
      setError(err.message || 'Could not load doctor records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoctors();
  }, []);

  const visibleDoctors = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return doctors;
    return doctors.filter((doctor) =>
      [doctor.name, doctor.phone, doctor.clinic_name, doctor.reg_no]
        .some((value) => String(value || '').toLowerCase().includes(term))
    );
  }, [doctors, search]);

  const resetForm = () => {
    setForm(emptyDoctor);
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Doctor name is required.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      setSuccess('');
      const payload = {
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        clinic_name: form.clinic_name.trim(),
        reg_no: form.reg_no.trim(),
      };
      if (editingId) {
        await api.updateDoctor(editingId, payload);
        setSuccess('Doctor details updated.');
      } else {
        await api.createDoctor(payload);
        setSuccess('Doctor added to the master list.');
      }
      resetForm();
      await loadDoctors();
    } catch (err) {
      setError(err.message || 'Could not save doctor details.');
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (doctor) => {
    setEditingId(doctor.id);
    setForm({
      name: doctor.name || '',
      phone: doctor.phone || '',
      clinic_name: doctor.clinic_name || doctor.clinic_hospital || '',
      reg_no: doctor.reg_no || '',
      is_active: Boolean(doctor.is_active),
    });
    setError('');
    setSuccess('');
  };

  const toggleDoctorStatus = async (doctor) => {
    const action = doctor.is_active ? 'deactivate' : 'reactivate';
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} ${doctor.name}?`)) return;
    try {
      setError('');
      setSuccess('');
      if (doctor.is_active) {
        await api.deactivateDoctor(doctor.id);
      } else {
        await api.updateDoctor(doctor.id, { is_active: true });
      }
      setSuccess(`${doctor.name} ${doctor.is_active ? 'deactivated' : 'reactivated'}.`);
      await loadDoctors();
    } catch (err) {
      setError(err.message || `Could not ${action} doctor.`);
    }
  };

  const reportByDoctor = new Map(report.map((row) => [row.id, row]));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Doctor Master & Compliance</h1>
            <p className="text-xs text-slate-500 font-medium">Maintain doctor details for POS selection and prescription records.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDoctors}
          disabled={loading}
          className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X className="w-4 h-4" /></button>
        </div>
      )}
      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-start">
        <form onSubmit={handleSubmit} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-sm text-slate-900">{editingId ? 'Edit Doctor' : 'Add Doctor'}</h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                Cancel
              </button>
            )}
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Doctor name *
            <input required maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none focus:border-blue-500" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Phone
            <input maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none focus:border-blue-500" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Clinic / hospital
            <input maxLength={200} value={form.clinic_name} onChange={(e) => setForm({ ...form, clinic_name: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none focus:border-blue-500" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Registration number <span className="font-normal text-slate-400">(optional)</span>
            <input maxLength={60} value={form.reg_no} onChange={(e) => setForm({ ...form, reg_no: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none focus:border-blue-500" />
          </label>
          {editingId && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active doctor
            </label>
          )}
          <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2">
            {editingId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add doctor'}
          </button>
        </form>

        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3 justify-between sm:items-center">
            <div>
              <h2 className="font-extrabold text-sm text-slate-900">Doctors</h2>
              <p className="text-[11px] text-slate-500 mt-1">Deactivation preserves historical invoice links.</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, clinic…" className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-3">Clinic</th>
                  <th className="py-3 px-3">Registration</th>
                  <th className="py-3 px-3 text-center">Linked invoices</th>
                  <th className="py-3 px-3 text-center">Schedule H/H1</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleDoctors.map((doctor) => {
                  const activity = reportByDoctor.get(doctor.id) || {};
                  return (
                    <tr key={doctor.id} className={!doctor.is_active ? 'opacity-60' : ''}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800">{doctor.name}</div>
                        <div className="text-[10px] text-slate-500">{doctor.phone || 'No phone'} · {doctor.is_active ? 'Active' : 'Inactive'}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{doctor.clinic_name || doctor.clinic_hospital || '—'}</td>
                      <td className="py-3 px-3 font-mono text-slate-600">{doctor.reg_no || '—'}</td>
                      <td className="py-3 px-3 text-center font-mono">{activity.invoice_count || 0}</td>
                      <td className="py-3 px-3 text-center font-mono">{activity.schedule_invoice_count || 0}</td>
                      <td className="py-3 px-4">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => beginEdit(doctor)} className="p-2 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50" title="Edit doctor">
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => toggleDoctorStatus(doctor)} className={`p-2 rounded-lg ${doctor.is_active ? 'text-slate-500 hover:text-rose-700 hover:bg-rose-50' : 'text-emerald-600 hover:bg-emerald-50'}`} title={doctor.is_active ? 'Deactivate doctor' : 'Reactivate doctor'}>
                            {doctor.is_active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && visibleDoctors.length === 0 && (
                  <tr><td colSpan="6" className="py-10 text-center text-slate-400">No doctors found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-4 py-3 flex items-center gap-2 text-[10px] text-slate-500">
            <Activity className="w-3.5 h-3.5 text-blue-600" />
            Activity counts are for compliance and reconciliation only; no commission or payment information is tracked.
          </div>
        </section>
      </div>
    </div>
  );
}
