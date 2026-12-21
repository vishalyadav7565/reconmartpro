import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../database/local_db_helper.dart';
import '../network/api_client.dart';

class StockAlertService {
  static final StockAlertService instance = StockAlertService._internal();
  static const MethodChannel _channel = MethodChannel('pharmacare/notifications');

  StockAlertService._internal();

  final ValueNotifier<List<Map<String, dynamic>>> lowStockNotifier =
      ValueNotifier<List<Map<String, dynamic>>>([]);

  final Set<String> _notifiedKeys = <String>{};

  Future<void> requestNotificationPermission() async {
    try {
      await _channel.invokeMethod('requestPermission');
    } catch (_) {}
  }

  List<Map<String, dynamic>> _normalizeRemoteItems(List<Map<String, dynamic>> raw) {
    final normalized = raw.map((m) {
      return <String, dynamic>{
        'id': m['id'],
        'name': m['name'] ?? 'Unknown Medicine',
        'generic_name': m['generic_name'] ?? '',
        'units_per_strip': (m['units_per_strip'] as num?)?.toInt() ?? 10,
        'min_stock_alert': (m['min_stock_alert'] as num?)?.toInt() ?? 20,
        'rack_location': m['rack_location'] ?? '',
        'total_loose': (m['total_loose_units'] as num?)?.toInt() ?? 0,
      };
    }).toList();

    normalized.sort((a, b) {
      final aLoose = (a['total_loose'] as int?) ?? 0;
      final bLoose = (b['total_loose'] as int?) ?? 0;
      if ((aLoose <= 0) != (bLoose <= 0)) {
        return aLoose <= 0 ? -1 : 1;
      }
      return aLoose.compareTo(bLoose);
    });
    return normalized;
  }

  Future<List<Map<String, dynamic>>> checkAndNotifyLowStock({
    bool tryRemote = true,
    bool showAndroidNotification = true,
  }) async {
    List<Map<String, dynamic>> items = await LocalDbHelper.instance.getLowStockItems();

    if (tryRemote) {
      try {
        final online = await ApiClient.instance.pingServer();
        if (online) {
          final remote = await ApiClient.instance.fetchLowStockAlerts();
          items = _normalizeRemoteItems(remote);
        }
      } catch (_) {}
    }

    lowStockNotifier.value = items;

    final currentKeys = items.map((m) {
      final loose = (m['total_loose'] as int?) ?? 0;
      return '${m['id']}:${loose <= 0 ? 'empty' : 'low'}';
    }).toSet();

    _notifiedKeys.removeWhere((k) => !currentKeys.contains(k));

    final newlyTriggered = items.where((m) {
      final loose = (m['total_loose'] as int?) ?? 0;
      final key = '${m['id']}:${loose <= 0 ? 'empty' : 'low'}';
      return !_notifiedKeys.contains(key);
    }).toList();

    if (newlyTriggered.isNotEmpty) {
      for (final m in newlyTriggered) {
        final loose = (m['total_loose'] as int?) ?? 0;
        _notifiedKeys.add('${m['id']}:${loose <= 0 ? 'empty' : 'low'}');
      }

      if (showAndroidNotification) {
        await _sendSystemNotification(newlyTriggered);
      }
    }

    return items;
  }

  Future<void> _sendSystemNotification(List<Map<String, dynamic>> items) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final storeName = prefs.getString('store_name') ?? 'Medical Store';
      final emptyCount = items.where((m) => ((m['total_loose'] as int?) ?? 0) <= 0).length;

      final title = emptyCount > 0
          ? '$storeName: Stock Alert ($emptyCount Empty, ${items.length} Low)'
          : '$storeName: Stock Running Low (${items.length} Items)';

      final preview = items
          .take(4)
          .map((m) {
            final loose = (m['total_loose'] as int?) ?? 0;
            return loose <= 0
                ? '${m['name']} (OUT OF STOCK)'
                : '${m['name']} ($loose left)';
          })
          .join(', ');
      final body = items.length > 4
          ? '$preview +${items.length - 4} more'
          : preview;

      await _channel.invokeMethod('showNotification', {
        'id': 2001,
        'title': title,
        'body': body,
      });
    } catch (_) {}
  }
}
