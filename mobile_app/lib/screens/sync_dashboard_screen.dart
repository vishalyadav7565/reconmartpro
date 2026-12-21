import 'package:flutter/material.dart';
import '../core/database/local_db_helper.dart';
import '../core/network/api_client.dart';
import '../core/sync/sync_manager.dart';
import 'pair_desktop_screen.dart';

class SyncDashboardScreen extends StatefulWidget {
  const SyncDashboardScreen({super.key});

  @override
  State<SyncDashboardScreen> createState() => _SyncDashboardScreenState();
}

class _SyncDashboardScreenState extends State<SyncDashboardScreen> {
  int _pendingSalesCount = 0;
  int _localRevision = 0;
  bool _isOnline = false;
  bool _isSyncing = false;
  String _serverUrl = '';
  String? _syncMessage;

  @override
  void initState() {
    super.initState();
    _refreshStatus();
  }

  Future<void> _refreshStatus() async {
    final pending = await LocalDbHelper.instance.getPendingSalesCount();
    final rev = await LocalDbHelper.instance.getLastSyncRevision();
    final url = await ApiClient.instance.getServerUrl();
    final online = await ApiClient.instance.pingServer();

    setState(() {
      _pendingSalesCount = pending;
      _localRevision = rev;
      _serverUrl = url;
      _isOnline = online;
    });
  }

  Future<void> _runSync() async {
    setState(() {
      _isSyncing = true;
      _syncMessage = null;
    });

    final res = await SyncManager.instance.performSync();
    await _refreshStatus();

    setState(() {
      _isSyncing = false;
      _syncMessage = res.message;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Offline Sync Hub', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _refreshStatus,
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Wi-Fi Connection Card
            Card(
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16.0),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: _isOnline ? Colors.green.shade900.withOpacity(0.3) : Colors.red.shade900.withOpacity(0.3),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        _isOnline ? Icons.wifi : Icons.wifi_off,
                        color: _isOnline ? Colors.greenAccent : Colors.redAccent,
                        size: 28,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _isOnline ? 'Wi-Fi Host Connected' : 'Desktop Server Offline',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 15,
                              color: _isOnline ? Colors.greenAccent : Colors.redAccent,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            _serverUrl,
                            style: const TextStyle(fontSize: 12, color: Colors.grey),
                          ),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: () async {
                        await Navigator.push(
                          context,
                          MaterialPageRoute(builder: (_) => const PairDesktopScreen()),
                        );
                        _refreshStatus();
                      },
                      child: const Text('Change'),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 16),

            // Pending Sales Metrics
            Row(
              children: [
                Expanded(
                  child: Card(
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Pending Sync', style: TextStyle(color: Colors.grey, fontSize: 12)),
                          const SizedBox(height: 6),
                          Text(
                            '$_pendingSalesCount',
                            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: Colors.amberAccent),
                          ),
                          const Text('Offline Bills queued', style: TextStyle(fontSize: 10, color: Colors.grey)),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Card(
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Local Sequence', style: TextStyle(color: Colors.grey, fontSize: 12)),
                          const SizedBox(height: 6),
                          Text(
                            '#$_localRevision',
                            style: const TextStyle(fontSize: 26, fontWeight: FontWeight.bold, color: Colors.tealAccent),
                          ),
                          const Text('Database Revision', style: TextStyle(fontSize: 10, color: Colors.grey)),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),

            const SizedBox(height: 24),

            // Sync Now Button
            SizedBox(
              height: 50,
              child: ElevatedButton.icon(
                onPressed: _isSyncing ? null : _runSync,
                icon: _isSyncing
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                    : const Icon(Icons.sync),
                label: Text(_isSyncing ? 'Synchronizing...' : 'Sync Now with Desktop'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.teal.shade600,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  textStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                ),
              ),
            ),

            if (_syncMessage != null) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.blueGrey.shade900,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  _syncMessage!,
                  style: const TextStyle(fontSize: 13, color: Colors.white70),
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
