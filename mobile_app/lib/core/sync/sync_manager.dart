import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';
import '../database/local_db_helper.dart';
import '../network/api_client.dart';
import '../services/stock_alert_service.dart';
import '../../models/medicine_model.dart';

class SyncResult {
  final bool success;
  final int pushedCount;
  final int serverRevision;
  final String message;

  SyncResult({
    required this.success,
    required this.pushedCount,
    required this.serverRevision,
    required this.message,
  });
}

class SyncManager {
  static final SyncManager instance = SyncManager._internal();
  static const String _deviceIdKey = 'pharmacare_device_uuid';
  String? _deviceId;

  SyncManager._internal();

  static Future<SyncResult> syncAll() => instance.performSync();

  Future<String> getDeviceId() async {
    if (_deviceId != null) return _deviceId!;
    final prefs = await SharedPreferences.getInstance();
    _deviceId = prefs.getString(_deviceIdKey);
    if (_deviceId == null) {
      _deviceId = const Uuid().v4();
      await prefs.setString(_deviceIdKey, _deviceId!);
    }
    return _deviceId!;
  }

  // Full Bi-Directional Sync Sequence
  Future<SyncResult> performSync({bool forceFullPull = false}) async {
    try {
      final deviceId = await getDeviceId();
      final db = LocalDbHelper.instance;
      final api = ApiClient.instance;

      // 1. Check Wi-Fi connection to Desktop Server
      final isOnline = await api.pingServer();
      if (!isOnline) {
        final serverUrl = await api.getServerUrl();
        return SyncResult(
          success: false,
          pushedCount: 0,
          serverRevision: 0,
          message: 'Cannot reach desktop server at $serverUrl. Verify Wi-Fi network.',
        );
      }

      // 2. Step 1: PUSH pending offline sales
      final pendingSales = await db.getPendingOfflineSales();
      int pushedCount = 0;

      if (pendingSales.isNotEmpty) {
        final pushRes = await api.pushChanges(
          deviceId: deviceId,
          offlineSales: pendingSales,
        );

        pushedCount = pushRes['pushed_sales_count'] as int? ?? pendingSales.length;

        // Mark pushed sales as SYNCED
        final txIds = pendingSales.map((s) => s.clientTxId).toList();
        await db.markSalesSynced(txIds);
      }

      // 3. Step 2: PULL latest updates from Desktop
      final currentLocalRev = forceFullPull ? 0 : await db.getLastSyncRevision();
      final pullRes = await api.pullChanges(
        deviceId: deviceId,
        sinceRevision: currentLocalRev,
      );

      final serverRev = pullRes['server_revision'] as int? ?? 0;
      final syncMode = pullRes['sync_mode'] as String? ?? 'DELTA';

      if (syncMode == 'FULL_BOOTSTRAP' && pullRes['medicines'] != null) {
        final medList = (pullRes['medicines'] as List<dynamic>)
            .map((m) => Medicine.fromJson(m as Map<String, dynamic>))
            .toList();
        await db.saveFullMedicinesSnapshot(medList);
      }

      // Update local revision tracker
      await db.setLastSyncRevision(serverRev);

      // Re-evaluate low stock thresholds and send Android notification if needed
      await StockAlertService.instance.checkAndNotifyLowStock(
        tryRemote: false,
        showAndroidNotification: true,
      );

      return SyncResult(
        success: true,
        pushedCount: pushedCount,
        serverRevision: serverRev,
        message: 'Sync completed! $pushedCount sales pushed, database updated to rev #$serverRev.',
      );
    } catch (e) {
      return SyncResult(
        success: false,
        pushedCount: 0,
        serverRevision: 0,
        message: 'Sync error: $e',
      );
    }
  }
}
