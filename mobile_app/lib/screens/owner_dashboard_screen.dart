import 'package:flutter/material.dart';
import '../core/database/local_db_helper.dart';
import '../core/services/stock_alert_service.dart';
import '../core/sync/sync_manager.dart';
import '../main.dart';
import 'bill_scanner_screen.dart';

class OwnerDashboardScreen extends StatefulWidget {
  final String storeName;

  const OwnerDashboardScreen({
    super.key,
    this.storeName = 'Medical Store',
  });

  @override
  State<OwnerDashboardScreen> createState() => _OwnerDashboardScreenState();
}

class _OwnerDashboardScreenState extends State<OwnerDashboardScreen> {
  bool _loading = true;
  double _todaySales = 0.0;
  int _todayBills = 0;
  int _totalMedicines = 0;
  int _lowStockCount = 0;
  int _pendingSyncCount = 0;
  List<Map<String, dynamic>> _lowStockItems = [];

  @override
  void initState() {
    super.initState();
    _loadMetrics();
  }

  Future<void> _loadMetrics() async {
    setState(() => _loading = true);
    final db = await LocalDbHelper.instance.database;

    // 1. Total medicines
    final medCountRes = await db.rawQuery('SELECT COUNT(*) as count FROM local_medicines');
    final medCount = (medCountRes.first['count'] as int?) ?? 0;

    // 2. Low stock items (live Desktop host if reachable, else local SQLite)
    final lowStockItems = await StockAlertService.instance.checkAndNotifyLowStock(
      tryRemote: true,
      showAndroidNotification: true,
    );

    // 3. Pending sync
    final pending = await LocalDbHelper.instance.getPendingSalesCount();

    // 4. Sales today from local offline sales
    final salesRes = await db.rawQuery('SELECT grand_total FROM offline_sales');
    double sales = 0.0;
    for (var row in salesRes) {
      sales += ((row['grand_total'] as num?)?.toDouble() ?? 0.0);
    }

    if (!mounted) return;
    setState(() {
      _totalMedicines = medCount;
      _lowStockItems = lowStockItems;
      _lowStockCount = lowStockItems.length;
      _pendingSyncCount = pending;
      _todaySales = sales;
      _todayBills = salesRes.length;
      _loading = false;
    });
  }

  Future<void> _openBillScanner() async {
    final imported = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => const BillScannerScreen()),
    );
    if (imported == true) {
      await _loadMetrics();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      appBar: AppBar(
        backgroundColor: const Color(0xFF1E293B),
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.storeName,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white),
              overflow: TextOverflow.ellipsis,
            ),
            const Text(
              'Owner Mobile Command Center',
              style: TextStyle(fontSize: 11, color: Colors.tealAccent),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.document_scanner_outlined, color: Colors.tealAccent),
            tooltip: 'Scan Physical Bill (OCR)',
            onPressed: _openBillScanner,
          ),
          IconButton(
            icon: const Icon(Icons.refresh, color: Colors.white),
            onPressed: _loadMetrics,
          ),
          IconButton(
            icon: const Icon(Icons.logout, color: Colors.redAccent),
            tooltip: 'Logout & Release Device',
            onPressed: () => performAppLogout(context),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Colors.tealAccent))
          : RefreshIndicator(
              onRefresh: _loadMetrics,
              color: Colors.tealAccent,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  // KPI: Offline Sales Today
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [Colors.teal.shade800, Colors.teal.shade600],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.teal.withOpacity(0.3),
                          blurRadius: 12,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'MOBILE COUNTER SALES',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: Colors.white70,
                                letterSpacing: 1.1,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                              decoration: BoxDecoration(
                                color: Colors.black26,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Text(
                                '$_todayBills Invoices',
                                style: const TextStyle(fontSize: 11, color: Colors.white, fontWeight: FontWeight.bold),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Text(
                          '₹${_todaySales.toStringAsFixed(2)}',
                          style: const TextStyle(
                            fontSize: 32,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                            fontFamily: 'monospace',
                          ),
                        ),
                        const SizedBox(height: 6),
                        const Text(
                          'Instant local offline cash billing transactions',
                          style: TextStyle(fontSize: 11, color: Colors.white70),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 16),

                  // 2x2 Metric Grid
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 12,
                    childAspectRatio: 1.35,
                    children: [
                      // Stock Catalog
                      _buildMetricCard(
                        title: 'MEDICINES',
                        value: '$_totalMedicines',
                        subtitle: 'Locally cached items',
                        icon: Icons.medication_outlined,
                        color: Colors.blueAccent,
                      ),

                      // Low Stock Alerts
                      _buildMetricCard(
                        title: 'LOW STOCK',
                        value: '$_lowStockCount',
                        subtitle: 'Below threshold',
                        icon: Icons.warning_amber_rounded,
                        color: Colors.amberAccent,
                      ),

                      // Pending Sync
                      _buildMetricCard(
                        title: 'PENDING SYNC',
                        value: '$_pendingSyncCount',
                        subtitle: 'Queued to upload',
                        icon: Icons.sync,
                        color: Colors.cyanAccent,
                      ),

                      // Host Authority Status
                      _buildMetricCard(
                        title: 'MASTER HOST',
                        value: 'SQLite WAL',
                        subtitle: 'Local Wi-Fi Authority',
                        icon: Icons.dns_outlined,
                        color: const Color(0xFF10B981),
                      ),
                    ],
                  ),

                  const SizedBox(height: 20),

                  // Before Stock Empty - Phone Dashboard Alerts
                  if (_lowStockItems.isNotEmpty) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFF1E293B),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: Colors.amberAccent.withValues(alpha: 0.45)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Icon(Icons.warning_amber_rounded, color: Colors.amberAccent, size: 20),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  'BEFORE STOCK EMPTY ($_lowStockCount ALERTS)',
                                  style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.bold,
                                    color: Colors.amberAccent,
                                    letterSpacing: 0.8,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                          ..._lowStockItems.take(6).map((m) {
                            final loose = (m['total_loose'] as num?)?.toInt() ?? 0;
                            final minAlert = (m['min_stock_alert'] as num?)?.toInt() ?? 20;
                            final rack = (m['rack_location'] ?? '').toString();
                            final isEmpty = loose <= 0;
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          (m['name'] ?? '').toString(),
                                          style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.bold,
                                            color: Colors.white,
                                          ),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                        Text(
                                          'Min: $minAlert units${rack.isNotEmpty ? ' • Rack $rack' : ''}',
                                          style: const TextStyle(fontSize: 11, color: Colors.white54),
                                        ),
                                      ],
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                    decoration: BoxDecoration(
                                      color: isEmpty
                                          ? Colors.redAccent.withValues(alpha: 0.2)
                                          : Colors.amber.withValues(alpha: 0.18),
                                      borderRadius: BorderRadius.circular(8),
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
                                ],
                              ),
                            );
                          }),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                  ],

                  // Quick Action Buttons
                  const Text(
                    'OWNER TOOLS',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: Colors.white54,
                      letterSpacing: 1.1,
                    ),
                  ),
                  const SizedBox(height: 10),

                  _buildActionTile(
                    title: 'Scan Physical Bill (OCR)',
                    subtitle: 'Capture or upload distributor invoice to extract & import stock',
                    icon: Icons.document_scanner_outlined,
                    onTap: _openBillScanner,
                  ),

                  _buildActionTile(
                    title: 'Force Full Synchronization',
                    subtitle: 'Trigger bidirectional pull and push with Desktop Host',
                    icon: Icons.sync_problem_outlined,
                    onTap: () async {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Starting full Wi-Fi sync...')),
                      );
                      final res = await SyncManager.instance.performSync();
                      _loadMetrics();
                      if (mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(content: Text(res.message)),
                        );
                      }
                    },
                  ),

                  _buildActionTile(
                    title: 'Inventory Audit & Shelf Verification',
                    subtitle: 'Scan any medicine shelf barcode to view batch stocks',
                    icon: Icons.qr_code_scanner,
                    onTap: () {
                      // Handled by bottom navigation
                    },
                  ),
                ],
              ),
            ),
    );
  }

  Widget _buildMetricCard({
    required String title,
    required String value,
    required String subtitle,
    required IconData icon,
    required Color color,
  }) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.white.withOpacity(0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                title,
                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white54),
              ),
              Icon(icon, size: 18, color: color),
            ],
          ),
          Text(
            value,
            style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: color, fontFamily: 'monospace'),
          ),
          Text(
            subtitle,
            style: const TextStyle(fontSize: 10, color: Colors.white38),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }

  Widget _buildActionTile({
    required String title,
    required String subtitle,
    required IconData icon,
    required VoidCallback onTap,
  }) {
    return Card(
      color: const Color(0xFF1E293B),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: Colors.teal.withOpacity(0.15),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(icon, color: Colors.tealAccent, size: 20),
        ),
        title: Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white)),
        subtitle: Text(subtitle, style: const TextStyle(fontSize: 11, color: Colors.white54)),
        trailing: const Icon(Icons.chevron_right, color: Colors.white30),
        onTap: onTap,
      ),
    );
  }
}
