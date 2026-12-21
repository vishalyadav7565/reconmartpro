import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:uuid/uuid.dart';
import '../core/database/local_db_helper.dart';
import '../core/network/api_client.dart';
import '../core/services/stock_alert_service.dart';
import '../core/sync/sync_manager.dart';
import '../main.dart';
import '../models/medicine_model.dart';
import '../models/sale_model.dart';

class MobilePosScreen extends StatefulWidget {
  const MobilePosScreen({super.key});

  @override
  State<MobilePosScreen> createState() => _MobilePosScreenState();
}

class _MobilePosScreenState extends State<MobilePosScreen> {
  final List<OfflineCartItem> _cart = [];
  final TextEditingController _customerController = TextEditingController(text: 'Walk-in Customer');
  final TextEditingController _doctorController = TextEditingController();
  final TextEditingController _searchController = TextEditingController();
  final MobileScannerController _scannerController = MobileScannerController(
    detectionSpeed: DetectionSpeed.normal,
    facing: CameraFacing.back,
    torchEnabled: false,
    formats: const [BarcodeFormat.all],
  );
  bool _cameraActive = true;
  bool _torchOn = false;
  String? _lastScannedBarcode;
  DateTime? _lastScanTime;
  List<Medicine> _searchResults = [];
  bool _isSaving = false;

  @override
  void dispose() {
    _scannerController.dispose();
    _customerController.dispose();
    _doctorController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _onBarcodeDetected(BarcodeCapture capture) async {
    final now = DateTime.now();
    // Debounce barcode scanning by 1.2 seconds
    if (_lastScanTime != null && now.difference(_lastScanTime!).inMilliseconds < 1200) {
      return;
    }

    final barcodes = capture.barcodes;
    for (var b in barcodes) {
      final code = (b.rawValue ?? b.displayValue)?.trim();
      if (code != null && code.isNotEmpty) {
        _lastScanTime = now;
        _lastScannedBarcode = code;
        HapticFeedback.mediumImpact();
        await _addMedicineByBarcode(code);
        break;
      }
    }
  }

  Future<void> _addMedicineByBarcode(String barcode) async {
    // If the user scanned the Desktop Pairing QR code
    if (barcode.contains('server_url') || (barcode.startsWith('http://') && barcode.contains(':8000'))) {
      try {
        String serverUrl = '';
        if (barcode.startsWith('{')) {
          final data = jsonDecode(barcode) as Map<String, dynamic>;
          serverUrl = data['server_url'] as String? ?? '';
        } else {
          serverUrl = barcode;
        }

        if (serverUrl.isNotEmpty) {
          await ApiClient.instance.setServerUrl(serverUrl);
          final res = await SyncManager.instance.performSync();
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(res.success ? 'Desktop Paired ($serverUrl) & Catalog Synced!' : res.message),
                backgroundColor: res.success ? Colors.teal : Colors.orange,
              ),
            );
          }
          return;
        }
      } catch (_) {}
    }

    final med = await LocalDbHelper.instance.getMedicineByBarcode(barcode);
    if (med == null) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Scanned "$barcode": Not in phone catalog. Sync required?'),
            action: SnackBarAction(
              label: 'Sync Now',
              onPressed: () async {
                final res = await SyncManager.instance.performSync();
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(res.success ? 'Catalog synced!' : res.message),
                    ),
                  );
                }
              },
            ),
            duration: const Duration(seconds: 4),
          ),
        );
      }
      return;
    }
    _addMedicineToCart(med);
  }

  void _addMedicineToCart(Medicine med) {
    if (med.batches.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('No batches available for ${med.name}')),
      );
      return;
    }

    // Default to earliest batch (FEFO)
    final batch = med.batches.first;
    final existingIdx = _cart.indexWhere((item) =>
        item.medicineId == med.id && item.batchId == batch.id && item.unitType == 'STRIP');

    setState(() {
      if (existingIdx > -1) {
        _cart[existingIdx].quantity += 1;
      } else {
        _cart.add(OfflineCartItem(
          medicineId: med.id,
          medicineName: med.name,
          batchId: batch.id,
          batchNo: batch.batchNo,
          expiryDate: batch.expiryDate,
          unitType: 'STRIP',
          quantity: 1,
          unitPrice: batch.saleRatePerStrip,
        ));
      }
      _searchResults = [];
      _searchController.clear();
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Added ${med.name}'),
        duration: const Duration(milliseconds: 900),
      ),
    );
  }

  double get _grandTotal => _cart.fold(0.0, (sum, it) => sum + it.totalPrice);

  Future<void> _completeOfflineBill() async {
    if (_cart.isEmpty) return;
    setState(() => _isSaving = true);

    try {
      final txId = const Uuid().v4();
      final invoice = OfflineSaleInvoice(
        clientTxId: txId,
        customerName: _customerController.text.trim().isEmpty ? 'Walk-in Customer' : _customerController.text.trim(),
        doctorName: _doctorController.text.trim(),
        paymentMode: 'CASH',
        grandTotal: _grandTotal,
        createdAt: DateTime.now().toIso8601String(),
        syncStatus: 'PENDING',
        items: List.from(_cart),
      );

      final soldMedicineIds = _cart.map((it) => it.medicineId).toSet();

      // 1. Save to local SQLite
      await LocalDbHelper.instance.saveOfflineSale(invoice);

      // 2. Clear cart
      setState(() {
        _cart.clear();
        _customerController.text = 'Walk-in Customer';
        _doctorController.clear();
      });

      // 3. Check stock thresholds immediately and trigger phone screen & system notification
      final lowItems = await StockAlertService.instance.checkAndNotifyLowStock(
        tryRemote: false,
        showAndroidNotification: true,
      );
      final affectedLow = lowItems
          .where((m) => soldMedicineIds.contains(m['id']))
          .toList();

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Bill saved offline successfully in local SQLite!'),
            backgroundColor: Colors.teal,
          ),
        );
        if (affectedLow.isNotEmpty) {
          final summary = affectedLow
              .map((m) => '${m['name']} (${m['total_loose']} left)')
              .join(', ');
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Low Stock Alert before empty: $summary'),
              backgroundColor: Colors.deepOrange,
              duration: const Duration(seconds: 5),
            ),
          );
        }
      }

      // 4. Trigger opportunistic background sync to desktop if connected
      SyncManager.instance.performSync();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error saving sale: $e'), backgroundColor: Colors.red),
        );
      }
    } finally {
      setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mobile POS Counter', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: Icon(_cameraActive ? Icons.videocam_off : Icons.camera_alt),
            onPressed: () => setState(() => _cameraActive = !_cameraActive),
            tooltip: _cameraActive ? 'Stop Scanner' : 'Open Camera Scanner',
          ),
          IconButton(
            icon: const Icon(Icons.logout, color: Colors.redAccent),
            tooltip: 'Logout & Release Device',
            onPressed: () => performAppLogout(context),
          ),
        ],
      ),
      body: Column(
        children: [
          // Live Camera Barcode Scanner
          if (_cameraActive)
            SizedBox(
              height: 220,
              child: Stack(
                children: [
                  MobileScanner(
                    controller: _scannerController,
                    onDetect: _onBarcodeDetected,
                    errorBuilder: (context, error, child) {
                      return Container(
                        color: Colors.black87,
                        alignment: Alignment.center,
                        padding: const EdgeInsets.all(16.0),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.videocam_off, color: Colors.amber, size: 36),
                            const SizedBox(height: 8),
                            Text(
                              'Camera permission required for scanning.\nPlease enable Camera in Android Settings > Apps > PharmaCare.',
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: Colors.white70, fontSize: 12),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                  IgnorePointer(
                    child: Center(
                      child: Container(
                        width: 250,
                        height: 90,
                        decoration: BoxDecoration(
                          border: Border.all(color: Colors.greenAccent, width: 2),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: const [
                            Icon(Icons.qr_code_scanner, color: Colors.white70, size: 22),
                            SizedBox(height: 4),
                            Text(
                              'Align Medicine Barcode',
                              style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    top: 8,
                    right: 8,
                    child: Row(
                      children: [
                        IconButton(
                          icon: Icon(
                            _torchOn ? Icons.flash_on : Icons.flash_off,
                            color: _torchOn ? Colors.amber : Colors.white,
                          ),
                          onPressed: () {
                            _scannerController.toggleTorch();
                            setState(() => _torchOn = !_torchOn);
                          },
                          tooltip: 'Toggle Flashlight',
                        ),
                        IconButton(
                          icon: const Icon(Icons.cameraswitch, color: Colors.white),
                          onPressed: () => _scannerController.switchCamera(),
                          tooltip: 'Switch Camera',
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            )
          else
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 8.0),
              child: ElevatedButton.icon(
                onPressed: () => setState(() => _cameraActive = true),
                icon: const Icon(Icons.camera_alt),
                label: const Text('Open Camera Barcode Scanner'),
                style: ElevatedButton.styleFrom(
                  minimumSize: const Size.fromHeight(42),
                ),
              ),
            ),

          // Search Field
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12.0, vertical: 8.0),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: 'Search medicine by name / salt...',
                prefixIcon: const Icon(Icons.search),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                isDense: true,
              ),
              onChanged: (val) async {
                if (val.trim().length >= 2) {
                  final res = await LocalDbHelper.instance.searchMedicines(val.trim());
                  setState(() => _searchResults = res);
                } else {
                  setState(() => _searchResults = []);
                }
              },
            ),
          ),

          // Search results dropdown
          if (_searchResults.isNotEmpty)
            Container(
              height: 160,
              margin: const EdgeInsets.symmetric(horizontal: 12),
              decoration: BoxDecoration(
                color: Colors.grey.shade900,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.grey.shade700),
              ),
              child: ListView.builder(
                itemCount: _searchResults.length,
                itemBuilder: (ctx, i) {
                  final m = _searchResults[i];
                  return ListTile(
                    dense: true,
                    title: Text(m.name, style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.white)),
                    subtitle: Text('${m.genericName} • ${m.totalStrips} strips available', style: const TextStyle(color: Colors.grey, fontSize: 11)),
                    trailing: const Icon(Icons.add_circle, color: Colors.greenAccent),
                    onTap: () => _addMedicineToCart(m),
                  );
                },
              ),
            ),

          // Cart Items List
          Expanded(
            child: _cart.isEmpty
                ? const Center(
                    child: Text('No items in bill. Scan barcode or search above.', style: TextStyle(color: Colors.grey)),
                  )
                : ListView.builder(
                    itemCount: _cart.length,
                    itemBuilder: (ctx, idx) {
                      final item = _cart[idx];
                      return Card(
                        margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        child: Padding(
                          padding: const EdgeInsets.all(10.0),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      item.medicineName,
                                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                                    ),
                                  ),
                                  Text(
                                    '₹${item.totalPrice.toStringAsFixed(2)}',
                                    style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.greenAccent),
                                  ),
                                  IconButton(
                                    icon: const Icon(Icons.delete_outline, size: 20, color: Colors.redAccent),
                                    onPressed: () => setState(() => _cart.removeAt(idx)),
                                  ),
                                ],
                              ),
                              Row(
                                children: [
                                  Text(
                                    'B.No: ${item.batchNo} | Exp: ${item.expiryDate}',
                                    style: const TextStyle(fontSize: 11, color: Colors.grey),
                                  ),
                                  const Spacer(),
                                  // Unit Type Toggle
                                  ChoiceChip(
                                    label: const Text('Strip', style: TextStyle(fontSize: 10)),
                                    selected: item.unitType == 'STRIP',
                                    onSelected: (sel) {
                                      if (sel) setState(() => _cart[idx] = OfflineCartItem(
                                        medicineId: item.medicineId,
                                        medicineName: item.medicineName,
                                        batchId: item.batchId,
                                        batchNo: item.batchNo,
                                        expiryDate: item.expiryDate,
                                        unitType: 'STRIP',
                                        quantity: item.quantity,
                                        unitPrice: item.unitPrice,
                                      ));
                                    },
                                  ),
                                  const SizedBox(width: 4),
                                  ChoiceChip(
                                    label: const Text('Loose', style: TextStyle(fontSize: 10)),
                                    selected: item.unitType == 'LOOSE',
                                    onSelected: (sel) {
                                      if (sel) setState(() => _cart[idx] = OfflineCartItem(
                                        medicineId: item.medicineId,
                                        medicineName: item.medicineName,
                                        batchId: item.batchId,
                                        batchNo: item.batchNo,
                                        expiryDate: item.expiryDate,
                                        unitType: 'LOOSE',
                                        quantity: item.quantity,
                                        unitPrice: item.unitPrice / 10,
                                      ));
                                    },
                                  ),
                                  const SizedBox(width: 8),
                                  // Quantity +/-
                                  IconButton(
                                    icon: const Icon(Icons.remove_circle_outline, size: 20),
                                    onPressed: () {
                                      if (item.quantity > 1) {
                                        setState(() => item.quantity -= 1);
                                      }
                                    },
                                  ),
                                  Text('${item.quantity}', style: const TextStyle(fontWeight: FontWeight.bold)),
                                  IconButton(
                                    icon: const Icon(Icons.add_circle_outline, size: 20),
                                    onPressed: () {
                                      setState(() => item.quantity += 1);
                                    },
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),

          // Bottom Checkout Card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.grey.shade900,
              border: Border(top: BorderSide(color: Colors.grey.shade800)),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text('Total Amount:', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                    Text(
                      '₹${_grandTotal.toStringAsFixed(2)}',
                      style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Colors.greenAccent),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton.icon(
                    onPressed: _cart.isEmpty || _isSaving ? null : _completeOfflineBill,
                    icon: _isSaving
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.check_circle),
                    label: Text(_isSaving ? 'Saving...' : 'Save Bill (Works Offline)'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.teal.shade600,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
