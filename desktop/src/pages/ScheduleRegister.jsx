import React, { useState, useEffect } from 'react';
import { ShieldAlert, Printer, Filter, Calendar, CheckCircle } from 'lucide-react';
import { api } from '../services/api';

export default function ScheduleRegister() {
  const [registerRows, setRegisterRows] = useState([]);
  const [scheduleFilter, setScheduleFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRegister();
  }, [scheduleFilter]);

  const loadRegister = async () => {
    try {
      setLoading(true);
      const data = await api.getScheduleRegister({
        schedule: scheduleFilter || undefined
      });
      setRegisterRows(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center shadow-md shadow-amber-500/20 text-white">
            <ShieldAlert className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Schedule H / H1 / X Drug Register</h1>
            <p className="text-xs text-slate-500 font-medium">Statutory Pharmacist Register for Controlled & Antibiotic Dispensing</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl flex items-center space-x-2 border border-slate-200 transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print Register for Inspection</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: '', label: 'All Controlled Drugs' },
          { id: 'SCHEDULE_H', label: 'Schedule H' },
          { id: 'SCHEDULE_H1', label: 'Schedule H1 (Antibiotics)' },
          { id: 'SCHEDULE_X', label: 'Schedule X' },
          { id: 'NARCOTIC', label: 'Narcotics & Psychotropics' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setScheduleFilter(item.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              scheduleFilter === item.id
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-3">Invoice #</th>
                <th className="py-3 px-3">Customer / Patient</th>
                <th className="py-3 px-3">Prescribing Doctor</th>
                <th className="py-3 px-3">Council Reg #</th>
                <th className="py-3 px-3">Medicine Dispensed</th>
                <th className="py-3 px-3">Batch #</th>
                <th className="py-3 px-3 text-center">Qty Dispensed</th>
                <th className="py-3 px-4 text-center">Schedule Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan="9" className="text-center py-10 text-slate-400">Loading statutory register...</td>
                </tr>
              ) : registerRows.length === 0 ? (
                <tr>
                  <td colSpan="9" className="text-center py-12 text-slate-400">
                    <CheckCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No schedule transactions recorded under this filter.
                  </td>
                </tr>
              ) : (
                registerRows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 text-slate-500">{r.sale_date}</td>
                    <td className="py-3 px-3 font-mono font-bold text-blue-700">{r.invoice_no}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{r.customer_name}</div>
                      <div className="text-[10px] text-slate-400">{r.customer_phone || 'Walk-in'}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-800">{r.doctor_name || '—'}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">{r.doctor_reg_no || '—'}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">{r.medicine_name}</td>
                    <td className="py-3 px-3 font-mono text-slate-700">{r.batch_no}</td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-900">
                      {r.quantity} {r.unit_type}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        {r.schedule_type}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
