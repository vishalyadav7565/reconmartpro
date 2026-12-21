import 'dart:async';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'core/network/api_client.dart';
import 'core/services/stock_alert_service.dart';
import 'core/sync/sync_manager.dart';
import 'screens/login_screen.dart';
import 'screens/owner_dashboard_screen.dart';
import 'screens/mobile_pos_screen.dart';
import 'screens/stock_lookup_screen.dart';
import 'screens/sync_dashboard_screen.dart';
import 'screens/pair_desktop_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final savedRole = prefs.getString('user_role');
  final savedToken = prefs.getString('auth_token');
  final savedStoreName = prefs.getString('store_name') ?? 'Medical Store';

  final isLoggedIn = savedRole != null &&
      savedToken != null &&
      savedToken.trim().isNotEmpty;

  runApp(
    PharmaCareApp(
      initialRole: isLoggedIn ? savedRole : null,
      initialStoreName: savedStoreName,
    ),
  );
}

Future<void> performAppLogout(BuildContext context) async {
  final prefs = await SharedPreferences.getInstance();
  final token = prefs.getString('auth_token') ?? '';
  final username = prefs.getString('username') ?? '';
  final deviceId = await SyncManager.instance.getDeviceId();

  await ApiClient.instance.logoutUser(
    token: token,
    deviceId: deviceId,
    username: username,
  );

  await prefs.remove('auth_token');
  await prefs.remove('user_role');
  await prefs.remove('user_name');
  await prefs.remove('username');

  if (context.mounted) {
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }
}

class PharmaCareApp extends StatelessWidget {
  final String? initialRole;
  final String initialStoreName;

  const PharmaCareApp({
    super.key,
    this.initialRole,
    this.initialStoreName = 'Medical Store',
  });

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: initialStoreName,
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        primaryColor: Colors.teal,
        scaffoldBackgroundColor: const Color(0xFF0F172A),
        cardColor: const Color(0xFF1E293B),
        colorScheme: const ColorScheme.dark(
          primary: Colors.tealAccent,
          secondary: Color(0xFF10B981),
          surface: Color(0xFF1E293B),
        ),
        useMaterial3: true,
      ),
      home: initialRole != null
          ? MainNavigationShell(
              initialRole: initialRole!,
              storeName: initialStoreName,
            )
          : const LoginScreen(),
    );
  }
}

class MainNavigationShell extends StatefulWidget {
  final String initialRole;
  final String storeName;

  const MainNavigationShell({
    super.key,
    this.initialRole = 'OWNER',
    this.storeName = 'Medical Store',
  });

  @override
  State<MainNavigationShell> createState() => _MainNavigationShellState();
}

class _MainNavigationShellState extends State<MainNavigationShell> {
  int _currentIndex = 0;
  late String _currentRole;
  late String _storeName;
  Timer? _stockAlertTimer;
  bool _bannerDismissed = false;

  @override
  void initState() {
    super.initState();
    _currentRole = widget.initialRole;
    _storeName = widget.storeName;
    _verifySessionAndStore();
    _initLowStockAlerts();
  }

  @override
  void dispose() {
    _stockAlertTimer?.cancel();
    super.dispose();
  }

  Future<void> _initLowStockAlerts() async {
    await StockAlertService.instance.requestNotificationPermission();
    await StockAlertService.instance.checkAndNotifyLowStock(
      tryRemote: true,
      showAndroidNotification: true,
    );
    _stockAlertTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      StockAlertService.instance.checkAndNotifyLowStock(
        tryRemote: true,
        showAndroidNotification: true,
      );
    });
  }

  void _showLowStockSheet(List<Map<String, dynamic>> items) {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF1E293B),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.warning_amber_rounded, color: Colors.amberAccent),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Before Stock Empty (${items.length} Alerts)',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, color: Colors.white54),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: items.length,
                    separatorBuilder: (_, __) => const Divider(color: Colors.white12),
                    itemBuilder: (_, i) {
                      final m = items[i];
                      final loose = (m['total_loose'] as num?)?.toInt() ?? 0;
                      final minAlert = (m['min_stock_alert'] as num?)?.toInt() ?? 20;
                      final rack = (m['rack_location'] ?? '').toString();
                      final isEmpty = loose <= 0;
                      return ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          (m['name'] ?? '').toString(),
                          style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                        subtitle: Text(
                          'Min alert: $minAlert units${rack.isNotEmpty ? ' • Rack $rack' : ''}',
                          style: const TextStyle(color: Colors.white54, fontSize: 11),
                        ),
                        trailing: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: isEmpty ? Colors.redAccent.withValues(alpha: 0.2) : Colors.amber.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(
                              color: isEmpty ? Colors.redAccent : Colors.amberAccent,
                            ),
                          ),
                          child: Text(
                            isEmpty ? 'OUT OF STOCK' : '$loose left',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: isEmpty ? Colors.redAccent : Colors.amberAccent,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _verifySessionAndStore() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('auth_token') ?? '';
    if (token.isEmpty) return;

    try {
      final online = await ApiClient.instance.pingServer();
      if (!online) return; // Allow offline operation when Desktop Wi-Fi is unreachable

      final deviceId = await SyncManager.instance.getDeviceId();
      final sess = await ApiClient.instance.validateSession(
        token: token,
        deviceId: deviceId,
      );
      if (!mounted) return;

      if (sess['valid'] == false) {
        await performAppLogout(context);
        return;
      }

      final store = sess['store'] as Map<String, dynamic>?;
      final remoteName = (store?['store_name'] as String?)?.trim();
      if (remoteName != null && remoteName.isNotEmpty) {
        await prefs.setString('store_name', remoteName);
        if (mounted) {
          setState(() => _storeName = remoteName);
        }
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final isOwner = _currentRole == 'OWNER';

    final pages = isOwner
        ? [
            OwnerDashboardScreen(storeName: _storeName),
            const MobilePosScreen(),
            const StockLookupScreen(),
            const SyncDashboardScreen(),
            const PairDesktopScreen(),
          ]
        : const [
            MobilePosScreen(),
            StockLookupScreen(),
            SyncDashboardScreen(),
            PairDesktopScreen(),
          ];

    final destinations = isOwner
        ? const [
            NavigationDestination(
              icon: Icon(Icons.dashboard_outlined),
              selectedIcon: Icon(Icons.dashboard, color: Colors.tealAccent),
              label: 'Dashboard',
            ),
            NavigationDestination(
              icon: Icon(Icons.point_of_sale_outlined),
              selectedIcon: Icon(Icons.point_of_sale, color: Colors.tealAccent),
              label: 'POS Counter',
            ),
            NavigationDestination(
              icon: Icon(Icons.qr_code_scanner_outlined),
              selectedIcon: Icon(Icons.qr_code_scanner, color: Colors.tealAccent),
              label: 'Stock Lookup',
            ),
            NavigationDestination(
              icon: Icon(Icons.sync_outlined),
              selectedIcon: Icon(Icons.sync, color: Colors.tealAccent),
              label: 'Sync Hub',
            ),
            NavigationDestination(
              icon: Icon(Icons.phonelink_setup_outlined),
              selectedIcon: Icon(Icons.phonelink_setup, color: Colors.tealAccent),
              label: 'Pair Host',
            ),
          ]
        : const [
            NavigationDestination(
              icon: Icon(Icons.point_of_sale_outlined),
              selectedIcon: Icon(Icons.point_of_sale, color: Colors.tealAccent),
              label: 'POS Counter',
            ),
            NavigationDestination(
              icon: Icon(Icons.qr_code_scanner_outlined),
              selectedIcon: Icon(Icons.qr_code_scanner, color: Colors.tealAccent),
              label: 'Stock Lookup',
            ),
            NavigationDestination(
              icon: Icon(Icons.sync_outlined),
              selectedIcon: Icon(Icons.sync, color: Colors.tealAccent),
              label: 'Sync Hub',
            ),
            NavigationDestination(
              icon: Icon(Icons.phonelink_setup_outlined),
              selectedIcon: Icon(Icons.phonelink_setup, color: Colors.tealAccent),
              label: 'Pair Host',
            ),
          ];

    return Scaffold(
      body: Column(
        children: [
          ValueListenableBuilder<List<Map<String, dynamic>>>(
            valueListenable: StockAlertService.instance.lowStockNotifier,
            builder: (ctx, lowItems, _) {
              if (lowItems.isEmpty || _bannerDismissed) {
                return const SizedBox.shrink();
              }
              final emptyCount = lowItems
                  .where((m) => ((m['total_loose'] as num?)?.toInt() ?? 0) <= 0)
                  .length;
              return Material(
                color: emptyCount > 0 ? const Color(0xFF7F1D1D) : const Color(0xFF78350F),
                child: SafeArea(
                  bottom: false,
                  child: InkWell(
                    onTap: () => _showLowStockSheet(lowItems),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      child: Row(
                        children: [
                          const Icon(Icons.notifications_active, color: Colors.amberAccent, size: 18),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              emptyCount > 0
                                  ? 'Stock Alert: ${lowItems.length} low ($emptyCount empty) — Tap to view'
                                  : 'Low Stock Alert: ${lowItems.length} medicine(s) near empty — Tap to view',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          InkWell(
                            onTap: () => setState(() => _bannerDismissed = true),
                            child: const Padding(
                              padding: EdgeInsets.all(2),
                              child: Icon(Icons.close, color: Colors.white70, size: 16),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
          Expanded(
            child: pages[_currentIndex < pages.length ? _currentIndex : 0],
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentIndex < pages.length ? _currentIndex : 0,
        onDestinationSelected: (idx) => setState(() => _currentIndex = idx),
        backgroundColor: const Color(0xFF0F172A),
        indicatorColor: Colors.teal.shade800,
        destinations: destinations,
      ),
    );
  }
}
