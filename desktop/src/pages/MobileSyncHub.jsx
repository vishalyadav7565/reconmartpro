import React, { useState, useEffect } from 'react';
import { 
  Smartphone, QrCode, Wifi, RefreshCw, CheckCircle, 
  Clock, ShieldCheck, Laptop, Database, ArrowRightLeft,
  AlertCircle, Check
} from 'lucide-react';
import { api } from '../services/api';

export default function MobileSyncHub() {
  const [networkInfo, setNetworkInfo] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    loadSyncData();
    const interval = setInterval(loadSyncData, 10000);
    return () => clearInterval(interval);
  }, []);

  const loadSyncData = async () => {
    try {
      const [net, st, devs] = await Promise.all([
        api.getNetworkInfo(),
        api.getSyncStatus(),
        api.getConnectedDevices()
      ]);
      setNetworkInfo(net);
      setSyncStatus(st);
      setDevices(devs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const refreshData = async () => {
    setIsRefreshing(true);
    await loadSyncData();
    setIsRefreshing(false);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shadow-md shadow-emerald-500/20 text-white">
            <Smartphone className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Mobile Wi-Fi Synchronization Hub</h1>
            <p className="text-xs text-slate-500 font-medium">Desktop Master Host • Local LAN Wi-Fi Protocol • Offline Mobile Terminals</p>
          </div>
        </div>

        <button
          onClick={refreshData}
          disabled={isRefreshing}
          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh Terminals</span>
        </button>
      </div>

      {/* Network & QR Pairing Section */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* QR Code Card (5 cols) */}
        <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col items-center text-center">
          <div className="p-2.5 bg-emerald-50 rounded-2xl text-emerald-700 mb-3 border border-emerald-100">
            <QrCode className="w-6 h-6 stroke-[2.5]" />
          </div>

          <h3 className="font-extrabold text-slate-900 text-base">Pair Android Terminal</h3>
          <p className="text-xs text-slate-500 max-w-xs mt-1 mb-4">
            Scan this dynamic QR code with the PharmaCare Pro Android app to instantly pair over local Wi-Fi.
          </p>

          <div className="p-3 bg-white rounded-2xl border-2 border-slate-200 shadow-inner flex items-center justify-center">
            {(networkInfo?.qr_code_data_url || networkInfo?.qr_code_base64) ? (
              <img
                src={networkInfo.qr_code_data_url || networkInfo.qr_code_base64}
                alt="Pairing QR Code"
                className="w-48 h-48 rounded-lg object-contain"
              />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-400">
                Generating QR code...
              </div>
            )}
          </div>

          <div className="mt-4 w-full bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Local Wi-Fi Endpoint:</span>
              <span className="font-mono font-bold text-emerald-700">
                {networkInfo ? `http://${networkInfo.local_ip}:${networkInfo.port}` : 'Detecting...'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Subnet Status:</span>
              <span className="text-emerald-700 font-bold flex items-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>LAN Host Active</span>
              </span>
            </div>
          </div>
        </div>

        {/* Sync Architecture & Operational Metrics (7 cols) */}
        <div className="md:col-span-7 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Master Change Revision</span>
              <div className="mt-2 text-3xl font-black text-blue-700 font-mono">
                #{syncStatus ? syncStatus.current_server_revision : 0}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Monotonic change sequence for deltas</p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Registered Android Terminals</span>
              <div className="mt-2 text-3xl font-black text-emerald-600 font-mono">
                {devices.length}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Active mobile devices in pharmacy</p>
            </div>
          </div>

          {/* Sync Guarantee Details */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h4 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
              <ShieldCheck className="w-4.5 h-4.5 text-blue-600" />
              <span>Offline Architecture Safeguards</span>
            </h4>

            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="flex items-start space-x-2.5">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <p>
                  <strong>Zero-Internet Operation:</strong> All transactions, inventory lookups, and mobile billing operate 100% offline within your pharmacy store Wi-Fi.
                </p>
              </div>

              <div className="flex items-start space-x-2.5">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <p>
                  <strong>Idempotent UUID Prevention:</strong> Every bill generated on mobile carries a unique <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">client_tx_id</code>, guaranteeing that retries or Wi-Fi reconnects never produce duplicate sales.
                </p>
              </div>

              <div className="flex items-start space-x-2.5">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <p>
                  <strong>No Inventory Overwrite:</strong> Stock deductions use delta operations rather than absolute overwrite, ensuring that concurrent sales across multiple mobile staff remain accurate.
                </p>
              </div>
            </div>
          </div>

          {/* Step-by-step Setup instructions */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 text-xs text-blue-900 space-y-2">
            <h5 className="font-extrabold text-blue-950">How to Connect Android Staff / Owner Phones:</h5>
            <ol className="list-decimal list-inside space-y-1 text-blue-800">
              <li>Ensure the Android device is connected to the same Wi-Fi router as this PC.</li>
              <li>Open the <strong>PharmaCare Pro</strong> app on Android and tap <strong>Scan QR to Pair</strong>.</li>
              <li>Point camera at the QR code on the left. The app will immediately pair and sync inventory!</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Connected Android Terminals Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex justify-between items-center">
          <span className="font-extrabold text-sm text-slate-900">Registered Android Mobile Devices ({devices.length})</span>
          <span className="text-xs text-slate-500 font-medium">Desktop Authority Host</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Device Name</th>
                <th className="py-3 px-3">Device ID</th>
                <th className="py-3 px-3">Authorized Role</th>
                <th className="py-3 px-3">IP Address</th>
                <th className="py-3 px-3 text-right">Synced Revision</th>
                <th className="py-3 px-4 text-right">Last Sync Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {devices.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-10 text-slate-400">
                    No Android mobile devices paired yet. Scan the QR code above from the app.
                  </td>
                </tr>
              ) : (
                devices.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 flex items-center space-x-2">
                      <Smartphone className="w-4 h-4 text-emerald-600" />
                      <span>{d.device_name}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-500 text-[11px]">{d.device_id}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                        {d.role || 'STAFF'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">{d.ip_address || 'Wi-Fi LAN'}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">#{d.last_sync_revision}</td>
                    <td className="py-3 px-4 text-right text-slate-500">
                      {d.last_sync_at ? new Date(d.last_sync_at).toLocaleString() : 'Just registered'}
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
