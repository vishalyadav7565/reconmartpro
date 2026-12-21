import 'dart:convert';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../core/network/api_client.dart';
import '../core/sync/sync_manager.dart';
import '../models/scanned_invoice_model.dart';
import 'pair_desktop_screen.dart';

class BillScannerScreen extends StatefulWidget {
  const BillScannerScreen({super.key});

  @override
  State<BillScannerScreen> createState() => _BillScannerScreenState();
}

class _BillScannerScreenState extends State<BillScannerScreen> {
  final ImagePicker _imagePicker = ImagePicker();

  bool _isHostOnline = false;
  String _serverUrl = '';
  bool _isScanning = false;
  bool _isImporting = false;
  bool _enhanceContrast = true;
  int _rotateDeg = 0;
  bool _showPreviewImage = false;

  String? _selectedFilePath;
  String? _selectedFileName;
  String? _errorMessage;
  ScannedInvoiceResult? _scanResult;
  Uint8List? _previewBytes;

  // Editable invoice header controllers
  final TextEditingController _supplierNameCtrl = TextEditingController();
  final TextEditingController _gstinCtrl = TextEditingController();
  final TextEditingController _dlNoCtrl = TextEditingController();
  final TextEditingController _invoiceNoCtrl = TextEditingController();
  final TextEditingController _invoiceDateCtrl = TextEditingController();
  final TextEditingController _paidAmountCtrl = TextEditingController(text: '0');

  String _paymentMode = 'BANK_TRANSFER';
  bool _isPaidInFull = false;

  @override
  void initState() {
    super.initState();
    _checkHostConnection();
  }

  @override
  void dispose() {
    _supplierNameCtrl.dispose();
    _gstinCtrl.dispose();
    _dlNoCtrl.dispose();
    _invoiceNoCtrl.dispose();
    _invoiceDateCtrl.dispose();
    _paidAmountCtrl.dispose();
    super.dispose();
  }

  Future<void> _checkHostConnection() async {
    final url = await ApiClient.instance.getServerUrl();
    final online = await ApiClient.instance.pingServer();
    if (!mounted) return;
    setState(() {
      _serverUrl = url;
      _isHostOnline = online;
    });
  }

  Future<void> _pickFromCameraOrGallery(ImageSource source) async {
    try {
      final picked = await _imagePicker.pickImage(
        source: source,
        maxWidth: 1600,
        maxHeight: 1600,
        imageQuality: 88,
      );
      if (picked == null) return;
      await _scanFile(picked.path, picked.name);
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = 'Failed to capture image: $e');
    }
  }

  Future<void> _pickDocumentFile() async {
    try {
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
      );
      if (file == null || file.path == null) return;
      await _scanFile(file.path!, file.name);
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = 'Failed to pick file: $e');
    }
  }

  Future<void> _scanFile(String filePath, String fileName) async {
    setState(() {
      _selectedFilePath = filePath;
      _selectedFileName = fileName;
      _isScanning = true;
      _errorMessage = null;
    });

    try {
      final online = await ApiClient.instance.pingServer();
      if (!online) {
        final url = await ApiClient.instance.getServerUrl();
        throw Exception(
          'Desktop Host ($url) is unreachable. Connect to the same Wi-Fi and pair the host first.',
        );
      }

      final result = await ApiClient.instance.scanPurchaseInvoice(
        filePath: filePath,
        fileName: fileName,
        enhance: _enhanceContrast,
        rotateDeg: _rotateDeg,
      );

      if (!mounted) return;
      _populateFromScanResult(result);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isScanning = false;
        _errorMessage = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  void _populateFromScanResult(ScannedInvoiceResult result) {
    _supplierNameCtrl.text = result.metadata.supplierName;
    _gstinCtrl.text = result.metadata.gstin;
    _dlNoCtrl.text = result.metadata.dlNumber;
    _invoiceNoCtrl.text = result.metadata.supplierInvoiceNo;
    _invoiceDateCtrl.text = result.metadata.invoiceDate;

    Uint8List? decodedPreview;
    final rawPreview = result.previewImageUrl;
    if (rawPreview != null && rawPreview.contains('base64,')) {
      try {
        final b64 = rawPreview.split('base64,').last;
        decodedPreview = base64Decode(b64);
      } catch (_) {}
    }

    setState(() {
      _isHostOnline = true;
      _scanResult = result;
      _previewBytes = decodedPreview;
      _isScanning = false;
      _errorMessage = null;
      if (_isPaidInFull) {
        _paidAmountCtrl.text = _calculatedGrandTotal.toStringAsFixed(2);
      }
    });
  }

  double get _calculatedGrandTotal {
    final res = _scanResult;
    if (res == null) return 0.0;
    double total = 0.0;
    for (final item in res.items) {
      if (item.isSelected) {
        total += item.lineTotal;
      }
    }
    return double.parse(total.toStringAsFixed(2));
  }

  int get _selectedItemCount {
    final res = _scanResult;
    if (res == null) return 0;
    return res.items.where((it) => it.isSelected).length;
  }

  Future<void> _selectInvoiceDate() async {
    final initial = DateTime.tryParse(_invoiceDateCtrl.text.trim()) ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(2035),
    );
    if (picked != null) {
      _invoiceDateCtrl.text = picked.toIso8601String().split('T').first;
    }
  }

  void _addManualItem() {
    final res = _scanResult;
    if (res == null) return;

    final nextRowId = res.items.isEmpty
        ? 1
        : res.items.map((e) => e.rowId).reduce((a, b) => a > b ? a : b) + 1;
    final defaultExpiry = DateTime.now()
        .add(const Duration(days: 730))
        .toIso8601String()
        .split('T')
        .first;

    final newItem = ScannedInvoiceItem(
      rowId: nextRowId,
      medicineName: 'New Medicine',
      batchNo: 'BTH-${nextRowId.toString().padLeft(2, '0')}',
      expiryDate: defaultExpiry,
      quantityStrips: 10,
      purchaseRatePerStrip: 50.0,
      mrpPerStrip: 70.0,
      sellingPricePerStrip: 70.0,
      gstRate: 12.0,
    )..recalculateLineTotal();

    setState(() {
      res.items.add(newItem);
      if (_isPaidInFull) {
        _paidAmountCtrl.text = _calculatedGrandTotal.toStringAsFixed(2);
      }
    });
    _showItemEditor(res.items.length - 1);
  }

  String? _validateBeforeImport() {
    final res = _scanResult;
    if (res == null) return 'Please scan a physical bill first.';
    if (_supplierNameCtrl.text.trim().isEmpty) {
      return 'Supplier Name is required.';
    }
    if (_invoiceNoCtrl.text.trim().isEmpty) {
      return 'Supplier Invoice No is required.';
    }
    if (DateTime.tryParse(_invoiceDateCtrl.text.trim()) == null) {
      return 'Invoice Date must be in YYYY-MM-DD format.';
    }

    final selectedItems = res.items.where((it) => it.isSelected).toList();
    if (selectedItems.isEmpty) {
      return 'Select at least one medicine item to import.';
    }

    for (var i = 0; i < selectedItems.length; i++) {
      final item = selectedItems[i];
      if (item.medicineName.trim().isEmpty) {
        return 'Selected item #${i + 1} has an empty medicine name.';
      }
      if (item.batchNo.trim().isEmpty) {
        return '${item.medicineName} is missing a batch number.';
      }
      if (DateTime.tryParse(item.expiryDate.trim()) == null) {
        return '${item.medicineName} needs a valid expiry date (YYYY-MM-DD).';
      }
      if (item.quantityStrips <= 0) {
        return '${item.medicineName} quantity must be greater than 0.';
      }
    }
    return null;
  }

  Future<void> _importToInventory({bool forceImport = false}) async {
    final validationError = _validateBeforeImport();
    if (validationError != null) {
      setState(() => _errorMessage = validationError);
      return;
    }

    final res = _scanResult!;
    final selectedItems = res.items.where((it) => it.isSelected).toList();
    final grandTotal = _calculatedGrandTotal;
    final paidAmt = _isPaidInFull
        ? grandTotal
        : (double.tryParse(_paidAmountCtrl.text.trim()) ?? 0.0);

    final payload = {
      'supplier_name': _supplierNameCtrl.text.trim(),
      'supplier_id': res.metadata.supplierId,
      'gstin': _gstinCtrl.text.trim(),
      'dl_number': _dlNoCtrl.text.trim(),
      'supplier_invoice_no': _invoiceNoCtrl.text.trim(),
      'invoice_date': _invoiceDateCtrl.text.trim(),
      'grand_total': grandTotal,
      'paid_amount': paidAmt < 0 ? 0.0 : paidAmt,
      'payment_mode': _paymentMode,
      'temp_file_id': res.tempFileId,
      'force_import': forceImport,
      'items': selectedItems.map((it) => it.toImportJson()).toList(),
    };

    setState(() {
      _isImporting = true;
      _errorMessage = null;
    });

    try {
      final importRes = await ApiClient.instance.importVerifiedInvoice(payload);
      // Pull updated medicines & batches into mobile SQLite immediately
      final syncRes = await SyncManager.instance.performSync(forceFullPull: true);

      if (!mounted) return;
      setState(() => _isImporting = false);
      await _showImportSuccessDialog(importRes, syncRes);
    } on DuplicateInvoiceException catch (e) {
      if (!mounted) return;
      setState(() => _isImporting = false);
      final shouldForce = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: const Color(0xFF1E293B),
          title: const Text(
            'Duplicate Invoice Detected',
            style: TextStyle(color: Colors.amberAccent, fontWeight: FontWeight.bold),
          ),
          content: Text(
            '${e.message}\n\nDo you still want to import this bill into stock?',
            style: const TextStyle(color: Colors.white70, fontSize: 13),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: Colors.amber.shade700),
              child: const Text('Force Import', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      );
      if (shouldForce == true) {
        await _importToInventory(forceImport: true);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isImporting = false;
        _errorMessage = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _showImportSuccessDialog(
    Map<String, dynamic> importRes,
    SyncResult syncRes,
  ) async {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF1E293B),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Row(
          children: [
            Icon(Icons.check_circle, color: Color(0xFF10B981), size: 28),
            SizedBox(width: 10),
            Expanded(
              child: Text(
                'Bill Imported to Stock',
                style: TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Purchase Ref: ${importRes['purchase_no'] ?? ''}',
              style: const TextStyle(color: Colors.tealAccent, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            _summaryLine('Supplier', '${importRes['supplier_name'] ?? ''}'),
            _summaryLine('Invoice No', '${importRes['supplier_invoice_no'] ?? ''}'),
            _summaryLine('Items Imported', '${importRes['total_medicines_imported'] ?? 0}'),
            _summaryLine('New Medicines', '${importRes['new_medicines_created'] ?? 0}'),
            _summaryLine('New Batches', '${importRes['new_batches_created'] ?? 0}'),
            _summaryLine('Batches Restocked', '${importRes['batches_restocked'] ?? 0}'),
            _summaryLine('Grand Total', '₹${importRes['grand_total'] ?? 0}'),
            const Divider(color: Colors.white12, height: 18),
            Text(
              syncRes.success
                  ? 'Local phone stock synced to rev #${syncRes.serverRevision}.'
                  : 'Imported on Desktop. Sync warning: ${syncRes.message}',
              style: TextStyle(
                fontSize: 11,
                color: syncRes.success ? Colors.white60 : Colors.amberAccent,
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () {
              Navigator.pop(ctx);
              setState(() {
                _scanResult = null;
                _previewBytes = null;
                _selectedFilePath = null;
                _selectedFileName = null;
                _rotateDeg = 0;
              });
            },
            child: const Text('Scan Another Bill'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(ctx);
              Navigator.pop(context, true);
            },
            style: ElevatedButton.styleFrom(backgroundColor: Colors.teal),
            child: const Text('Done', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  Widget _summaryLine(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: Colors.white54, fontSize: 12)),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showItemEditor(int index) async {
    final res = _scanResult;
    if (res == null || index < 0 || index >= res.items.length) return;
    final item = res.items[index];

    final nameCtrl = TextEditingController(text: item.medicineName);
    final companyCtrl = TextEditingController(text: item.company);
    final saltCtrl = TextEditingController(text: item.saltComposition);
    final hsnCtrl = TextEditingController(text: item.hsnCode);
    final formCtrl = TextEditingController(text: item.dosageForm);
    final packCtrl = TextEditingController(text: item.packSize.toString());
    final batchCtrl = TextEditingController(text: item.batchNo);
    final expiryCtrl = TextEditingController(text: item.expiryDate);
    final qtyCtrl = TextEditingController(text: item.quantityStrips.toString());
    final freeCtrl = TextEditingController(text: item.freeStrips.toString());
    final rateCtrl = TextEditingController(text: item.purchaseRatePerStrip.toString());
    final mrpCtrl = TextEditingController(text: item.mrpPerStrip.toString());
    final saleCtrl = TextEditingController(text: item.sellingPricePerStrip.toString());
    final discCtrl = TextEditingController(text: item.discountPercent.toString());
    final gstCtrl = TextEditingController(text: item.gstRate.toString());

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF1E293B),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 16,
          right: 16,
          top: 16,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Edit Extracted Item',
                    style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, color: Colors.white54),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              _editField(nameCtrl, 'Medicine Name *'),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _editField(batchCtrl, 'Batch No *')),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(expiryCtrl, 'Expiry (YYYY-MM-DD) *')),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _editField(qtyCtrl, 'Qty (Strips) *', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(freeCtrl, 'Free Strips', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(packCtrl, 'Pack Size', isNumber: true)),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _editField(rateCtrl, 'PTR / Rate ₹', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(mrpCtrl, 'MRP ₹', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(saleCtrl, 'Sale Rate ₹', isNumber: true)),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _editField(discCtrl, 'Disc %', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(gstCtrl, 'GST %', isNumber: true)),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(hsnCtrl, 'HSN Code')),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(child: _editField(companyCtrl, 'Manufacturer')),
                  const SizedBox(width: 10),
                  Expanded(child: _editField(formCtrl, 'Dosage Form')),
                ],
              ),
              const SizedBox(height: 10),
              _editField(saltCtrl, 'Salt / Composition'),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: () {
                  setState(() {
                    item.medicineName = nameCtrl.text.trim();
                    item.company = companyCtrl.text.trim();
                    item.saltComposition = saltCtrl.text.trim();
                    item.hsnCode = hsnCtrl.text.trim();
                    item.dosageForm = formCtrl.text.trim();
                    item.packSize = int.tryParse(packCtrl.text.trim()) ?? item.packSize;
                    item.batchNo = batchCtrl.text.trim();
                    item.expiryDate = expiryCtrl.text.trim();
                    item.quantityStrips = int.tryParse(qtyCtrl.text.trim()) ?? item.quantityStrips;
                    item.freeStrips = int.tryParse(freeCtrl.text.trim()) ?? item.freeStrips;
                    item.purchaseRatePerStrip =
                        double.tryParse(rateCtrl.text.trim()) ?? item.purchaseRatePerStrip;
                    item.mrpPerStrip = double.tryParse(mrpCtrl.text.trim()) ?? item.mrpPerStrip;
                    item.sellingPricePerStrip =
                        double.tryParse(saleCtrl.text.trim()) ?? item.sellingPricePerStrip;
                    item.discountPercent =
                        double.tryParse(discCtrl.text.trim()) ?? item.discountPercent;
                    item.gstRate = double.tryParse(gstCtrl.text.trim()) ?? item.gstRate;
                    item.recalculateLineTotal();
                    if (_isPaidInFull) {
                      _paidAmountCtrl.text = _calculatedGrandTotal.toStringAsFixed(2);
                    }
                  });
                  Navigator.pop(ctx);
                },
                icon: const Icon(Icons.check, color: Colors.white),
                label: const Text('Save Item', style: TextStyle(color: Colors.white)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.teal,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _editField(
    TextEditingController controller,
    String label, {
    bool isNumber = false,
  }) {
    return TextField(
      controller: controller,
      keyboardType: isNumber
          ? const TextInputType.numberWithOptions(decimal: true)
          : TextInputType.text,
      style: const TextStyle(color: Colors.white, fontSize: 13),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: const TextStyle(color: Colors.white54, fontSize: 12),
        filled: true,
        fillColor: const Color(0xFF0F172A),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: Colors.tealAccent),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      appBar: AppBar(
        backgroundColor: const Color(0xFF1E293B),
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Physical Bill OCR Scanner',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: Colors.white),
            ),
            Text(
              'RapidOCR Extraction • Desktop Host',
              style: TextStyle(fontSize: 11, color: Colors.tealAccent),
            ),
          ],
        ),
        actions: [
          if (_scanResult != null)
            IconButton(
              icon: const Icon(Icons.restart_alt, color: Colors.white),
              tooltip: 'Clear & Scan Another',
              onPressed: _isScanning || _isImporting
                  ? null
                  : () {
                      setState(() {
                        _scanResult = null;
                        _previewBytes = null;
                        _selectedFilePath = null;
                        _selectedFileName = null;
                        _errorMessage = null;
                      });
                    },
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _buildHostStatusBanner(),
          const SizedBox(height: 12),
          _buildCaptureCard(),
          if (_errorMessage != null) ...[
            const SizedBox(height: 12),
            _buildErrorBanner(_errorMessage!),
          ],
          if (_isScanning) ...[
            const SizedBox(height: 20),
            _buildScanningIndicator(),
          ],
          if (_scanResult != null && !_isScanning) ...[
            const SizedBox(height: 16),
            _buildReviewSection(),
          ],
        ],
      ),
    );
  }

  Widget _buildHostStatusBanner() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: _isHostOnline
            ? const Color(0xFF10B981).withValues(alpha: 0.12)
            : Colors.amber.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: _isHostOnline
              ? const Color(0xFF10B981).withValues(alpha: 0.4)
              : Colors.amber.withValues(alpha: 0.4),
        ),
      ),
      child: Row(
        children: [
          Icon(
            _isHostOnline ? Icons.cloud_done_outlined : Icons.wifi_off,
            color: _isHostOnline ? const Color(0xFF10B981) : Colors.amberAccent,
            size: 20,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _isHostOnline ? 'Desktop OCR Host Connected' : 'Desktop OCR Host Offline',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: _isHostOnline ? const Color(0xFF10B981) : Colors.amberAccent,
                  ),
                ),
                Text(
                  _serverUrl.isEmpty ? 'Not paired' : _serverUrl,
                  style: const TextStyle(fontSize: 11, color: Colors.white60),
                  overflow: TextOverflow.ellipsis,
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
              _checkHostConnection();
            },
            child: Text(_isHostOnline ? 'Check' : 'Pair Host'),
          ),
        ],
      ),
    );
  }

  Widget _buildCaptureCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'CAPTURE OR UPLOAD PHYSICAL BILL',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.bold,
              color: Colors.tealAccent,
              letterSpacing: 1.0,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'Supports wholesale pharmacy bills (JPEG, PNG, WEBP, PDF). Extracts supplier, invoice #, batch, expiry, qty, PTR, MRP & GST.',
            style: TextStyle(fontSize: 12, color: Colors.white60),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _captureActionButton(
                  icon: Icons.camera_alt_outlined,
                  label: 'Camera',
                  color: Colors.teal,
                  onTap: _isScanning || _isImporting
                      ? null
                      : () => _pickFromCameraOrGallery(ImageSource.camera),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _captureActionButton(
                  icon: Icons.photo_library_outlined,
                  label: 'Gallery',
                  color: Colors.blueAccent,
                  onTap: _isScanning || _isImporting
                      ? null
                      : () => _pickFromCameraOrGallery(ImageSource.gallery),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _captureActionButton(
                  icon: Icons.picture_as_pdf_outlined,
                  label: 'PDF / File',
                  color: Colors.deepPurpleAccent,
                  onTap: _isScanning || _isImporting ? null : _pickDocumentFile,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: SwitchListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: const Text(
                    'Enhance Faded Print (CLAHE)',
                    style: TextStyle(fontSize: 12, color: Colors.white70),
                  ),
                  value: _enhanceContrast,
                  activeThumbColor: Colors.tealAccent,
                  onChanged: _isScanning
                      ? null
                      : (val) => setState(() => _enhanceContrast = val),
                ),
              ),
              OutlinedButton.icon(
                onPressed: _isScanning
                    ? null
                    : () {
                        setState(() => _rotateDeg = (_rotateDeg + 90) % 360);
                      },
                icon: const Icon(Icons.rotate_right, size: 16),
                label: Text('$_rotateDeg°', style: const TextStyle(fontSize: 12)),
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.white70,
                  side: BorderSide(color: Colors.white.withValues(alpha: 0.2)),
                ),
              ),
            ],
          ),
          if (_selectedFilePath != null) ...[
            const SizedBox(height: 6),
            Row(
              children: [
                const Icon(Icons.attach_file, size: 14, color: Colors.white54),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    _selectedFileName ?? _selectedFilePath!,
                    style: const TextStyle(fontSize: 11, color: Colors.white54),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                TextButton.icon(
                  onPressed: _isScanning || _isImporting
                      ? null
                      : () => _scanFile(_selectedFilePath!, _selectedFileName ?? 'bill.jpg'),
                  icon: const Icon(Icons.refresh, size: 15),
                  label: const Text('Re-Scan', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _captureActionButton({
    required IconData icon,
    required String label,
    required Color color,
    required VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.16),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: color.withValues(alpha: 0.4)),
        ),
        child: Column(
          children: [
            Icon(icon, color: Colors.white, size: 22),
            const SizedBox(height: 4),
            Text(
              label,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildErrorBanner(String message) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.redAccent.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.redAccent.withValues(alpha: 0.5)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline, color: Colors.redAccent, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(color: Colors.white, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildScanningIndicator() {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(18),
      ),
      child: const Column(
        children: [
          CircularProgressIndicator(color: Colors.tealAccent),
          SizedBox(height: 14),
          Text(
            'Extracting bill data with RapidOCR...',
            style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 14),
          ),
          SizedBox(height: 4),
          Text(
            'Detecting supplier, batch numbers, expiry dates & matching medicines',
            textAlign: TextAlign.center,
            style: TextStyle(color: Colors.white54, fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _buildReviewSection() {
    final res = _scanResult!;
    final items = res.items;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_previewBytes != null) ...[
          Container(
            decoration: BoxDecoration(
              color: const Color(0xFF1E293B),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              children: [
                ListTile(
                  dense: true,
                  leading: const Icon(Icons.image_outlined, color: Colors.tealAccent),
                  title: const Text(
                    'Scanned Bill Image Preview',
                    style: TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.bold),
                  ),
                  trailing: Icon(
                    _showPreviewImage ? Icons.expand_less : Icons.expand_more,
                    color: Colors.white60,
                  ),
                  onTap: () => setState(() => _showPreviewImage = !_showPreviewImage),
                ),
                if (_showPreviewImage)
                  Container(
                    height: 280,
                    margin: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: Colors.black,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: InteractiveViewer(
                      minScale: 0.8,
                      maxScale: 4.0,
                      child: Image.memory(_previewBytes!, fit: BoxFit.contain),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (res.metadata.isDuplicate) ...[
          Container(
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: Colors.amber.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.amberAccent),
            ),
            child: Row(
              children: [
                const Icon(Icons.warning_amber_rounded, color: Colors.amberAccent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    res.metadata.duplicateMessage,
                    style: const TextStyle(color: Colors.white, fontSize: 12),
                  ),
                ),
              ],
            ),
          ),
        ],
        _buildHeaderMetadataCard(),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'EXTRACTED ITEMS ($_selectedItemCount/${items.length})',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: Colors.white70,
                letterSpacing: 1.0,
              ),
            ),
            TextButton.icon(
              onPressed: _addManualItem,
              icon: const Icon(Icons.add_circle_outline, size: 17),
              label: const Text('Add Row', style: TextStyle(fontSize: 12)),
            ),
          ],
        ),
        const SizedBox(height: 4),
        if (items.isEmpty)
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xFF1E293B),
              borderRadius: BorderRadius.circular(16),
            ),
            child: const Text(
              'No medicine line items were detected automatically. Try enabling Enhance Contrast, rotating the image, or tapping "Add Row" above.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white60, fontSize: 12),
            ),
          )
        else
          ...List.generate(items.length, (idx) => _buildItemCard(items[idx], idx)),
        const SizedBox(height: 16),
        _buildImportFooterCard(),
      ],
    );
  }

  Widget _buildHeaderMetadataCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'SUPPLIER & BILL DETAILS',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.bold,
              color: Colors.tealAccent,
              letterSpacing: 1.0,
            ),
          ),
          const SizedBox(height: 12),
          _editField(_supplierNameCtrl, 'Supplier / Distributor Name *'),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: _editField(_invoiceNoCtrl, 'Invoice / Bill No *')),
              const SizedBox(width: 10),
              Expanded(
                child: GestureDetector(
                  onTap: _selectInvoiceDate,
                  child: AbsorbPointer(
                    child: _editField(_invoiceDateCtrl, 'Bill Date *'),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: _editField(_gstinCtrl, 'Supplier GSTIN')),
              const SizedBox(width: 10),
              Expanded(child: _editField(_dlNoCtrl, 'Drug License No')),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: _paymentMode,
                  dropdownColor: const Color(0xFF0F172A),
                  style: const TextStyle(color: Colors.white, fontSize: 13),
                  decoration: InputDecoration(
                    labelText: 'Payment Mode',
                    labelStyle: const TextStyle(color: Colors.white54, fontSize: 12),
                    filled: true,
                    fillColor: const Color(0xFF0F172A),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
                    ),
                  ),
                  items: const [
                    DropdownMenuItem(value: 'BANK_TRANSFER', child: Text('Bank Transfer')),
                    DropdownMenuItem(value: 'CASH', child: Text('Cash')),
                    DropdownMenuItem(value: 'UPI', child: Text('UPI')),
                    DropdownMenuItem(value: 'CREDIT', child: Text('Credit / Due')),
                  ],
                  onChanged: (val) {
                    if (val != null) setState(() => _paymentMode = val);
                  },
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _editField(_paidAmountCtrl, 'Paid Amount ₹', isNumber: true),
              ),
            ],
          ),
          SwitchListTile(
            dense: true,
            contentPadding: EdgeInsets.zero,
            title: const Text(
              'Mark Full Bill Paid',
              style: TextStyle(fontSize: 12, color: Colors.white70),
            ),
            value: _isPaidInFull,
            activeThumbColor: Colors.tealAccent,
            onChanged: (val) {
              setState(() {
                _isPaidInFull = val;
                _paidAmountCtrl.text = val
                    ? _calculatedGrandTotal.toStringAsFixed(2)
                    : '0';
              });
            },
          ),
        ],
      ),
    );
  }

  Widget _buildItemCard(ScannedInvoiceItem item, int idx) {
    Color matchColor;
    switch (item.matchStatus) {
      case 'EXACT_MATCH':
        matchColor = const Color(0xFF10B981);
        break;
      case 'POTENTIAL_MATCH':
        matchColor = Colors.amberAccent;
        break;
      default:
        matchColor = Colors.lightBlueAccent;
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: item.isSelected
              ? matchColor.withValues(alpha: 0.35)
              : Colors.white.withValues(alpha: 0.05),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Checkbox(
                value: item.isSelected,
                activeColor: Colors.tealAccent,
                onChanged: (val) {
                  setState(() {
                    item.isSelected = val ?? true;
                    if (_isPaidInFull) {
                      _paidAmountCtrl.text = _calculatedGrandTotal.toStringAsFixed(2);
                    }
                  });
                },
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.medicineName,
                      style: TextStyle(
                        color: item.isSelected ? Colors.white : Colors.white38,
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: [
                        _badge(item.matchStatus.replaceAll('_', ' '), matchColor),
                        _badge('OCR ${item.ocrConfidence.toStringAsFixed(0)}%', Colors.white54),
                        if (item.batchAction == 'UPDATE_EXISTING')
                          _badge('RESTOCK (+${item.currentStockStrips})', Colors.cyanAccent),
                      ],
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(Icons.edit_outlined, color: Colors.tealAccent, size: 20),
                onPressed: () => _showItemEditor(idx),
              ),
              IconButton(
                icon: const Icon(Icons.delete_outline, color: Colors.redAccent, size: 20),
                onPressed: () {
                  setState(() {
                    _scanResult!.items.removeAt(idx);
                    if (_isPaidInFull) {
                      _paidAmountCtrl.text = _calculatedGrandTotal.toStringAsFixed(2);
                    }
                  });
                },
              ),
            ],
          ),
          if (item.warnings.isNotEmpty) ...[
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              children: item.warnings
                  .map((w) => _badge(w, Colors.amberAccent))
                  .toList(),
            ),
          ],
          const Divider(color: Colors.white10, height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              _kvColumn('Batch', item.batchNo),
              _kvColumn('Expiry', item.expiryDate),
              _kvColumn('Qty', '${item.quantityStrips}${item.freeStrips > 0 ? '+${item.freeStrips}' : ''}'),
              _kvColumn('PTR', '₹${item.purchaseRatePerStrip.toStringAsFixed(2)}'),
              _kvColumn('MRP', '₹${item.mrpPerStrip.toStringAsFixed(2)}'),
              _kvColumn('Total', '₹${item.lineTotal.toStringAsFixed(2)}', highlight: true),
            ],
          ),
        ],
      ),
    );
  }

  Widget _badge(String text, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        text,
        style: TextStyle(color: color, fontSize: 10, fontWeight: FontWeight.w600),
      ),
    );
  }

  Widget _kvColumn(String k, String v, {bool highlight = false}) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(k, style: const TextStyle(color: Colors.white38, fontSize: 10)),
        Text(
          v,
          style: TextStyle(
            color: highlight ? Colors.tealAccent : Colors.white,
            fontSize: 12,
            fontWeight: highlight ? FontWeight.bold : FontWeight.w500,
          ),
        ),
      ],
    );
  }

  Widget _buildImportFooterCard() {
    final res = _scanResult!;
    final calculated = _calculatedGrandTotal;
    final ocrGrandTotal = res.metadata.grandTotal;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.tealAccent.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Calculated Import Total',
                style: TextStyle(color: Colors.white70, fontSize: 13),
              ),
              Text(
                '₹${calculated.toStringAsFixed(2)}',
                style: const TextStyle(
                  color: Colors.tealAccent,
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                  fontFamily: 'monospace',
                ),
              ),
            ],
          ),
          if (ocrGrandTotal > 0) ...[
            const SizedBox(height: 4),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Detected Bill Grand Total',
                  style: TextStyle(color: Colors.white54, fontSize: 11),
                ),
                Text(
                  '₹${ocrGrandTotal.toStringAsFixed(2)}',
                  style: const TextStyle(color: Colors.white70, fontSize: 12),
                ),
              ],
            ),
          ],
          const SizedBox(height: 14),
          ElevatedButton.icon(
            onPressed: _isImporting ? null : () => _importToInventory(),
            icon: _isImporting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Icon(Icons.inventory_2_outlined, color: Colors.white),
            label: Text(
              _isImporting
                  ? 'Importing & Syncing Stock...'
                  : 'Import $_selectedItemCount Items to Inventory',
              style: const TextStyle(
                color: Colors.white,
                fontSize: 14,
                fontWeight: FontWeight.bold,
              ),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF10B981),
              padding: const EdgeInsets.symmetric(vertical: 15),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
        ],
      ),
    );
  }
}
