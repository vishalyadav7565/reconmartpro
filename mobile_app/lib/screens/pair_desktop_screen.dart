import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../core/network/api_client.dart';
import '../core/sync/sync_manager.dart';

class PairDesktopScreen extends StatefulWidget {
  const PairDesktopScreen({super.key});

  @override
  State<PairDesktopScreen> createState() => _PairDesktopScreenState();
}

class _PairDesktopScreenState extends State<PairDesktopScreen> {
  final TextEditingController _ipController = TextEditingController();
  bool _isTesting = false;
  String _statusMessage = '';
  bool _isConnected = false;
  bool _showScanner = true;

  @override
  void initState() {
    super.initState();
    _loadCurrentServer();
  }

  Future<void> _loadCurrentServer() async {
    final url = await ApiClient.instance.getServerUrl();
    _ipController.text = url;
    _testConnection(silent: true);
  }

  Future<void> _testConnection({bool silent = false}) async {
    setState(() {
      _isTesting = true;
      if (!silent) _statusMessage = 'Connecting to desktop server...';
    });

    final success = await ApiClient.instance.pingServer();
    setState(() {
      _isTesting = false;
      _isConnected = success;
      _statusMessage = success
          ? 'Connected successfully to desktop master server!'
          : 'Failed to connect. Ensure phone is on the same Wi-Fi.';
    });
  }

  void _onBarcodeDetected(BarcodeCapture capture) async {
    final List<Barcode> barcodes = capture.barcodes;
    for (final barcode in barcodes) {
      if (barcode.rawValue != null) {
        final raw = barcode.rawValue!;
        try {
          // Parse JSON pairing payload
          final data = jsonDecode(raw) as Map<String, dynamic>;
          if (data.containsKey('server_url')) {
            final serverUrl = data['server_url'] as String;
            await ApiClient.instance.setServerUrl(serverUrl);
            _ipController.text = serverUrl;
            setState(() {
              _showScanner = false;
            });
            await _testConnection();
            // Automatically perform initial sync
            await SyncManager.instance.performSync();
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('Paired with $serverUrl and initial sync complete!')),
              );
            }
            break;
          }
        } catch (_) {
          // If raw text is just a URL or IP
          if (raw.startsWith('http://') || raw.contains(':8000')) {
            await ApiClient.instance.setServerUrl(raw);
            _ipController.text = raw;
            setState(() => _showScanner = false);
            await _testConnection();
            break;
          }
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Pair Desktop Host', style: TextStyle(fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: Icon(_showScanner ? Icons.keyboard : Icons.qr_code_scanner),
            onPressed: () => setState(() => _showScanner = !_showScanner),
            tooltip: _showScanner ? 'Manual Entry' : 'Scan QR',
          ),
        ],
      ),
      body: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_showScanner) ...[
                Card(
                  clipBehavior: Clip.antiAlias,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  elevation: 4,
                  child: Column(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 16),
                        color: Colors.blueGrey.shade900,
                        width: double.infinity,
                        child: const Text(
                          'Point Camera at Desktop Screen QR Code',
                          style: TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.bold),
                          textAlign: TextAlign.center,
                        ),
                      ),
                      SizedBox(
                        height: 260,
                        child: MobileScanner(
                          onDetect: _onBarcodeDetected,
                          errorBuilder: (context, error, child) {
                            return Container(
                              color: Colors.black87,
                              alignment: Alignment.center,
                              padding: const EdgeInsets.all(16.0),
                              child: const Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(Icons.videocam_off, color: Colors.amber, size: 36),
                                  SizedBox(height: 8),
                                  Text(
                                    'Camera permission required for QR scan.\nPlease enable Camera in Settings, or type the Desktop IP manually below.',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(color: Colors.white70, fontSize: 12),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],

              // Manual IP Section
              Card(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Desktop Server Wi-Fi URL',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: _ipController,
                        decoration: InputDecoration(
                          hintText: 'http://192.168.1.15:8000',
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                          prefixIcon: const Icon(Icons.wifi),
                          suffixIcon: IconButton(
                            icon: const Icon(Icons.check),
                            onPressed: () async {
                              await ApiClient.instance.setServerUrl(_ipController.text);
                              _testConnection();
                            },
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton.icon(
                        onPressed: _isTesting ? null : () => _testConnection(),
                        icon: _isTesting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Icon(Icons.network_check),
                        label: Text(_isTesting ? 'Testing...' : 'Test Connection'),
                        style: ElevatedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              if (_statusMessage.isNotEmpty) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: _isConnected ? Colors.green.shade900.withOpacity(0.3) : Colors.red.shade900.withOpacity(0.3),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: _isConnected ? Colors.green : Colors.red,
                    ),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _isConnected ? Icons.check_circle : Icons.error,
                        color: _isConnected ? Colors.greenAccent : Colors.redAccent,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _statusMessage,
                          style: TextStyle(
                            color: _isConnected ? Colors.greenAccent : Colors.redAccent,
                            fontSize: 13,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
