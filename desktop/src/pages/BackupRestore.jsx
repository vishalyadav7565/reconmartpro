import React, { useState, useEffect } from 'react';
import { 
  Database, Download, RefreshCw, HardDrive, 
  RotateCcw, ShieldCheck, CheckCircle, AlertTriangle, X,
  FileArchive, Clock
} from 'lucide-react';
import { api } from '../services/api';

export default function BackupRestore() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [restoreConfirmFile, setRestoreConfirmFile] = useState(null);

  useEffect(() => {
    loadBackups();
  }, []);

  const loadBackups = async () => {
    try {
      setLoading(true);
      const data = await api.getBackups();
      setBackups(data);
    } catch (err) {
      console.error(err);
      setErrorMsg('Error loading backup catalog.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBackup = async () => {
    try {
      setIsProcessing(true);
      setErrorMsg('');
      const res = await api.createBackup();
      setSuccessMsg(`Database snapshot created: ${res.backup_filename} (${(res.file_size_bytes / 1024).toFixed(1)} KB)`);
      loadBackups();
    } catch (err) {
      setErrorMsg(err.message || 'Error generating backup');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreConfirmFile) return;
    try {
      setIsProcessing(true);
      setErrorMsg('');
      const res = await api.restoreBackup(restoreConfirmFile);
      setSuccessMsg(`Database restored successfully from snapshot '${restoreConfirmFile}'! Previous database backed up to '${res.pre_restore_backup}'.`);
      setRestoreConfirmFile(null);
      loadBackups();
    } catch (err) {
      setErrorMsg(err.message || 'Error restoring database');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
            <Database className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Database Backup & Disaster Recovery</h1>
            <p className="text-xs text-slate-500 font-medium">Atomic Point-in-Time SQLite Snapshots • Zero-Downtime Hot Backup</p>
          </div>
        </div>

        <button
          onClick={handleCreateBackup}
          disabled={isProcessing}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-md shadow-blue-500/20 transition-all"
        >
          <Database className="w-4 h-4" />
          <span>{isProcessing ? 'Snapshotting...' : 'Create Instant Backup'}</span>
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

      {/* Information Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center space-x-2 text-blue-600">
            <ShieldCheck className="w-5 h-5" />
            <h4 className="font-bold text-slate-900 text-sm">WAL Point-In-Time Backup</h4>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Backups use SQLite Write-Ahead Logging (WAL) checkpointing to guarantee 100% ACID consistency without interrupting active POS billing counters.
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center space-x-2 text-emerald-600">
            <HardDrive className="w-5 h-5" />
            <h4 className="font-bold text-slate-900 text-sm">Local Storage Isolation</h4>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Snapshots are stored in the application's local user-data folder, separate from the install directory. No internet connection is required.
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex items-center space-x-2 text-indigo-600">
            <RotateCcw className="w-5 h-5" />
            <h4 className="font-bold text-slate-900 text-sm">Safe Failover Guarantee</h4>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Before restoring any past backup, the system automatically creates a safeguard snapshot of your active database, preventing any accidental data loss.
          </p>
        </div>
      </div>

      {/* Backups Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex justify-between items-center">
          <span className="font-extrabold text-sm text-slate-900">Available Backup Snapshots ({backups.length})</span>
          <button
            onClick={loadBackups}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center space-x-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Backup Filename</th>
                <th className="py-3 px-3">Date & Timestamp</th>
                <th className="py-3 px-3 text-right">File Size</th>
                <th className="py-3 px-4 text-center">Disaster Recovery Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr><td colSpan="4" className="text-center py-10 text-slate-400">Loading backup list...</td></tr>
              ) : backups.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-12 text-slate-400">
                    <FileArchive className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No snapshots created yet. Click "Create Instant Backup" above.
                  </td>
                </tr>
              ) : (
                backups.map((b, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 flex items-center space-x-2">
                      <FileArchive className="w-4 h-4 text-blue-600 flex-shrink-0" />
                      <span>{b.filename}</span>
                    </td>
                    <td className="py-3 px-3 text-slate-500">
                      {new Date(b.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'medium' })}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-700">
                      {(b.size_bytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-3 px-4 text-center space-x-2">
                      <a
                        href={api.getBackupDownloadUrl(b.filename)}
                        download
                        className="inline-flex items-center space-x-1 px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                      <button
                        onClick={() => setRestoreConfirmFile(b.filename)}
                        className="inline-flex items-center space-x-1 px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold transition-all"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore Point</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RESTORE CONFIRMATION MODAL */}
      {restoreConfirmFile && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 flex-shrink-0" />
              <h3 className="font-extrabold text-slate-900 text-lg">Confirm Database Rollback</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to restore the database to the point-in-time snapshot:
              <br />
              <strong className="font-mono text-slate-900 block mt-1 bg-slate-50 p-2 rounded border border-slate-200">
                {restoreConfirmFile}
              </strong>
            </p>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
              A precautionary safety backup of the current database will automatically be created before replacement.
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setRestoreConfirmFile(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmRestore}
                disabled={isProcessing}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-500/20"
              >
                {isProcessing ? 'Restoring...' : 'Yes, Restore Database'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
