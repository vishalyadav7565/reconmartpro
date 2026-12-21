import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/database/local_db_helper.dart';
import '../core/network/api_client.dart';
import '../core/sync/sync_manager.dart';
import '../models/medicine_model.dart';

class StockLookupScreen extends StatefulWidget {
  const StockLookupScreen({super.key});

  @override
  State<StockLookupScreen> createState() => _StockLookupScreenState();
}

class _StockLookupScreenState extends State<StockLookupScreen> {
  final TextEditingController _searchController = TextEditingController();
  final MobileScannerController _scannerController = MobileScannerController(
    detectionSpeed: DetectionSpeed.normal,
    facing: CameraFacing.back,
    torchEnabled: false,
    formats: const [BarcodeFormat.all],
  );
  Medicine? _scannedMedicine;
  bool _cameraActive = true;
  bool _torchOn = false;
  String? _statusText;

  @override
  void dispose() {
    _scannerController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  void _onBarcodeDetected(BarcodeCapture capture) async {
    for (var b in capture.barcodes) {
      final code = (b.rawValue ?? b.displayValue)?.trim();
      if (code != null && code.isNotEmpty) {
        await _lookupBarcode(code);
        break;
      }
    }
  }

  Future<void> _lookupBarcode(String code) async {
    // If the user scanned the Desktop Pairing QR code here
    if (code.contains('server_url') || (code.startsWith('http://') && code.contains(':8000'))) {
      try {
        String serverUrl = '';
        if (code.startsWith('{')) {
          final data = jsonDecode(code) as Map<String, dynamic>;
          serverUrl = data['server_url'] as String? ?? '';
        } else {
          serverUrl = code;
        }

        if (serverUrl.isNotEmpty) {
          await ApiClient.instance.setServerUrl(serverUrl);
          setState(() {
            _statusText = 'Pairing with desktop host: $serverUrl...';
          });
          final res = await SyncManager.instance.performSync();
          setState(() {
            _scannedMedicine = null;
            _statusText = res.success
                ? 'Desktop Paired ($serverUrl)! All medicines synced to phone.'
                : 'Paired with $serverUrl, but sync returned: ${res.message}';
          });
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(res.success ? 'Desktop Paired & Synced successfully!' : res.message),
                backgroundColor: res.success ? Colors.teal : Colors.orange,
              ),
            );
          }
          return;
        }
      } catch (_) {}
    }

    final med = await LocalDbHelper.instance.getMedicineByBarcode(code);
    setState(() {
      _scannedMedicine = med;
      _statusText = med != null ? null : 'No record found for barcode: $code. Please sync from Pair Desktop.';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Stock & Shelf Lookup', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: Icon(_cameraActive ? Icons.videocam_off : Icons.camera_alt),
            onPressed: () => setState(() => _cameraActive = !_cameraActive),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_cameraActive)
            SizedBox(
              height: 200,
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
                          children: const [
                            Icon(Icons.videocam_off, color: Colors.amber, size: 36),
                            SizedBox(height: 8),
                            Text(
                              'Camera permission required for scanning.\nPlease enable Camera in Android Settings.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: Colors.white70, fontSize: 12),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                  Positioned(
                    top: 8,
                    right: 8,
                    child: IconButton(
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
                  ),
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.all(12.0),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: 'Enter barcode or search...',
                suffixIcon: IconButton(
                  icon: const Icon(Icons.search),
                  onPressed: () => _lookupBarcode(_searchController.text.trim()),
                ),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
              onSubmitted: (val) => _lookupBarcode(val.trim()),
            ),
          ),
          if (_statusText != null)
            Padding(
              padding: const EdgeInsets.all(8.0),
              child: Text(_statusText!, style: const TextStyle(color: Colors.redAccent)),
            ),
          if (_scannedMedicine != null)
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(12.0),
                child: Card(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                _scannedMedicine!.name,
                                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                              decoration: BoxDecoration(
                                color: Colors.blueGrey.shade800,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                'Rack: ${_scannedMedicine!.rackLocation.isNotEmpty ? _scannedMedicine!.rackLocation : "N/A"}',
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Salt: ${_scannedMedicine!.genericName}',
                          style: const TextStyle(color: Colors.grey, fontSize: 13),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Category: ${_scannedMedicine!.category} | Schedule: ${_scannedMedicine!.scheduleType}',
                          style: const TextStyle(color: Colors.tealAccent, fontSize: 12),
                        ),
                        const Divider(height: 24),
                        const Text(
                          'Active Batches in Stock',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 8),
                        ..._scannedMedicine!.batches.map((b) {
                          return Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: Colors.grey.shade900,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text('Batch: ${b.batchNo}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                                    Text('Exp: ${b.expiryDate}', style: const TextStyle(fontSize: 11, color: Colors.grey)),
                                  ],
                                ),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    Text(
                                      '${b.quantityStrips} Strips + ${b.quantityLooseUnits} Loose',
                                      style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.greenAccent, fontSize: 13),
                                    ),
                                    Text('MRP: ₹${b.mrpPerStrip}', style: const TextStyle(fontSize: 11, color: Colors.grey)),
                                  ],
                                ),
                              ],
                            ),
                          );
                        }),
                      ],
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
