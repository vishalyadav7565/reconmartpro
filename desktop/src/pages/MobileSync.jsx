import React, { useState, useEffect } from 'react';
import { 
  Smartphone, QrCode, Wifi, RefreshCw, CheckCircle, 
  Clock, ShieldCheck, Laptop, Database, ArrowRightLeft
} from 'lucide-react';
import { api } from '../services/api';

export default function MobileSync() {
  const [networkInfo, setNetworkInfo] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    loadSyncData();
  }, []);

  const loadSyncData = async () => {
    try {
      setLoading(true);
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
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center space-x-2">
            <Smartphone className="w-6 h-6 text-emerald-400" />
            <span>Mobile Device Wi-Fi Synchronization</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Offline local Wi-Fi architecture: This desktop computer acts as the local master database host.
          </p>
        </div>

        <button
          onClick={refreshData}
          disabled={isRefreshing}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center space-x-2 border border-slate-700 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          <span>Refresh Sync Status</span>
        </button>
      </div>

      {/* Network & QR Pairing Section */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* QR Code Card (5 cols) */}
        <div className="md:col-span-5 bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl flex flex-col items-center text-center">
          <div className="p-2 bg-emerald-500/10 rounded-xl text-emerald-400 mb-3">
            <QrCode className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-white text-base">Instant Mobile Pairing QR</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            Open the PharmaCare Android app on your mobile device and scan this QR code to auto-connect over local Wi-Fi.
          </p>

          <div className="mt-5 p-4 bg-white rounded-2xl shadow-2xl border-4 border-emerald-500/30">
            {networkInfo?.qr_code_data_url ? (
              <img
                src={networkInfo.qr_code_data_url}
                alt="Wi-Fi Pairing QR Code"
                className="w-48 h-48 object-contain"
              />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center text-slate-400 text-xs">
                Generating QR...
              </div>
            )}
          </div>

          <div className="mt-5 w-full bg-slate-900/80 p-3 rounded-xl border border-slate-700/80 text-left space-y-1 text-xs">
            <div className="text-slate-400">Desktop Server Address:</div>
            <div className="font-mono font-bold text-emerald-400 text-sm break-all">
              {networkInfo?.server_url || 'http://localhost:8000'}
            </div>
            <div className="text-[11px] text-slate-500">Port: {networkInfo?.port || 8000} | Host: {networkInfo?.hostname}</div>
          </div>
        </div>

        {/* Sync Info & Instructions (7 cols) */}
        <div className="md:col-span-7 space-y-6">
          {/* Status Metrics */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 shadow-xl">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <Database className="w-4 h-4 text-emerald-400" />
                <span>Server Revision Counter</span>
              </div>
              <div className="text-3xl font-extrabold text-white font-mono">
                #{syncStatus?.current_server_revision || 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Monotonic change sequence</div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 shadow-xl">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <ArrowRightLeft className="w-4 h-4 text-teal-400" />
                <span>Paired Mobile Devices</span>
              </div>
              <div className="text-3xl font-extrabold text-emerald-400 font-mono">
                {devices.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Authorized terminals</div>
            </div>
          </div>

          {/* Architecture Card */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl space-y-3">
            <h3 className="font-bold text-white text-sm flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Offline-First Synchronization Architecture</span>
            </h3>
            <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
              <p>
                <strong>1. Zero Internet Required:</strong> Both desktop and Android mobile devices operate completely offline on the local Wi-Fi router.
              </p>
              <p>
                <strong>2. Dual Local SQLite Storage:</strong> The desktop stores master records in SQLite WAL mode. Android devices maintain a synchronized local SQLite replica with <code className="text-emerald-300">sqflite</code>.
              </p>
              <p>
                <strong>3. Bi-Directional Delta Sync:</strong> When mobile is connected, changes (stock updates, new bills, physical audits) sync automatically. If connection drops, pharmacists continue scanning and billing offline on mobile; records push upon reconnecting.
              </p>
            </div>
          </div>

          {/* Paired Devices List */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-5 shadow-xl space-y-3">
            <h3 className="font-bold text-white text-sm">Connected Android Devices</h3>
            {devices.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No mobile devices have synced yet. Scan the QR code with the Flutter Android app to pair.
              </p>
            ) : (
              <div className="divide-y divide-slate-700/60">
                {devices.map((d) => (
                  <div key={d.device_id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-white">{d.device_name}</div>
                      <div className="text-slate-400 text-[11px]">
                        ID: <span className="font-mono text-slate-300">{d.device_id.slice(0, 12)}...</span> • IP: {d.ip_address}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-emerald-400 font-bold font-mono">Rev #{d.last_sync_revision}</div>
                      <div className="text-[10px] text-slate-400">
                        {d.last_sync_at ? d.last_sync_at.slice(0, 16).replace('T', ' ') : 'Just now'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
