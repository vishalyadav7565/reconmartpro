class ScannedInvoiceMetadata {
  String supplierName;
  int? supplierId;
  String gstin;
  String dlNumber;
  String supplierInvoiceNo;
  String invoiceDate;
  double grandTotal;
  bool isDuplicate;
  String duplicateMessage;

  ScannedInvoiceMetadata({
    required this.supplierName,
    this.supplierId,
    this.gstin = '',
    this.dlNumber = '',
    required this.supplierInvoiceNo,
    required this.invoiceDate,
    this.grandTotal = 0.0,
    this.isDuplicate = false,
    this.duplicateMessage = '',
  });

  factory ScannedInvoiceMetadata.fromJson(Map<String, dynamic> json) {
    return ScannedInvoiceMetadata(
      supplierName: (json['supplier_name'] as String?) ?? 'Wholesale Pharma Distributor',
      supplierId: json['supplier_id'] as int?,
      gstin: (json['gstin'] as String?) ?? '',
      dlNumber: (json['dl_number'] as String?) ?? '',
      supplierInvoiceNo: (json['supplier_invoice_no'] as String?) ?? '',
      invoiceDate: (json['invoice_date'] as String?) ?? DateTime.now().toIso8601String().split('T').first,
      grandTotal: (json['grand_total'] as num?)?.toDouble() ?? 0.0,
      isDuplicate: (json['is_duplicate'] as bool?) ?? false,
      duplicateMessage: (json['duplicate_message'] as String?) ?? '',
    );
  }
}

class ScannedInvoiceSummary {
  int totalItems;
  int matchedExistingItems;
  int newProductItems;
  double calculatedSubtotal;

  ScannedInvoiceSummary({
    this.totalItems = 0,
    this.matchedExistingItems = 0,
    this.newProductItems = 0,
    this.calculatedSubtotal = 0.0,
  });

  factory ScannedInvoiceSummary.fromJson(Map<String, dynamic> json) {
    return ScannedInvoiceSummary(
      totalItems: (json['total_items'] as num?)?.toInt() ?? 0,
      matchedExistingItems: (json['matched_existing_items'] as num?)?.toInt() ?? 0,
      newProductItems: (json['new_product_items'] as num?)?.toInt() ?? 0,
      calculatedSubtotal: (json['calculated_subtotal'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class ScannedInvoiceItem {
  int rowId;
  String medicineName;
  String company;
  String saltComposition;
  String hsnCode;
  String dosageForm;
  int packSize;
  String barcode;
  String batchNo;
  String? mfgDate;
  String expiryDate;
  int quantityStrips;
  int freeStrips;
  double purchaseRatePerStrip;
  double mrpPerStrip;
  double sellingPricePerStrip;
  double discountPercent;
  double gstRate;
  double lineTotal;
  double ocrConfidence;
  String matchStatus;
  int? matchedMedicineId;
  String matchedMedicineName;
  String batchAction;
  int? existingBatchId;
  int currentStockStrips;
  List<String> warnings;
  bool isSelected;

  ScannedInvoiceItem({
    required this.rowId,
    required this.medicineName,
    this.company = 'Pharma Manufacturer',
    this.saltComposition = '',
    this.hsnCode = '3004',
    this.dosageForm = 'Tablet',
    this.packSize = 10,
    this.barcode = '',
    required this.batchNo,
    this.mfgDate,
    required this.expiryDate,
    this.quantityStrips = 1,
    this.freeStrips = 0,
    this.purchaseRatePerStrip = 0.0,
    this.mrpPerStrip = 0.0,
    this.sellingPricePerStrip = 0.0,
    this.discountPercent = 0.0,
    this.gstRate = 12.0,
    this.lineTotal = 0.0,
    this.ocrConfidence = 100.0,
    this.matchStatus = 'NEW_PRODUCT',
    this.matchedMedicineId,
    this.matchedMedicineName = '',
    this.batchAction = 'CREATE_NEW',
    this.existingBatchId,
    this.currentStockStrips = 0,
    this.warnings = const [],
    this.isSelected = true,
  });

  factory ScannedInvoiceItem.fromJson(Map<String, dynamic> json) {
    final medName = (json['medicine_name'] as String?) ?? '';
    return ScannedInvoiceItem(
      rowId: (json['row_id'] as num?)?.toInt() ?? 0,
      medicineName: medName,
      company: (json['company'] as String?) ?? 'Pharma Manufacturer',
      saltComposition: (json['salt_composition'] as String?) ?? '',
      hsnCode: (json['hsn_code'] as String?) ?? '3004',
      dosageForm: (json['dosage_form'] as String?) ?? 'Tablet',
      packSize: (json['pack_size'] as num?)?.toInt() ?? 10,
      barcode: (json['barcode'] as String?) ?? '',
      batchNo: (json['batch_no'] as String?) ?? '',
      mfgDate: json['mfg_date'] as String?,
      expiryDate: (json['expiry_date'] as String?) ?? '',
      quantityStrips: (json['quantity_strips'] as num?)?.toInt() ?? 1,
      freeStrips: (json['free_strips'] as num?)?.toInt() ?? 0,
      purchaseRatePerStrip: (json['purchase_rate_per_strip'] as num?)?.toDouble() ?? 0.0,
      mrpPerStrip: (json['mrp_per_strip'] as num?)?.toDouble() ?? 0.0,
      sellingPricePerStrip: (json['selling_price_per_strip'] as num?)?.toDouble() ?? 0.0,
      discountPercent: (json['discount_percent'] as num?)?.toDouble() ?? 0.0,
      gstRate: (json['gst_rate'] as num?)?.toDouble() ?? 12.0,
      lineTotal: (json['line_total'] as num?)?.toDouble() ?? 0.0,
      ocrConfidence: (json['ocr_confidence'] as num?)?.toDouble() ?? 0.0,
      matchStatus: (json['match_status'] as String?) ?? 'NEW_PRODUCT',
      matchedMedicineId: json['matched_medicine_id'] as int?,
      matchedMedicineName: (json['matched_medicine_name'] as String?) ?? medName,
      batchAction: (json['batch_action'] as String?) ?? 'CREATE_NEW',
      existingBatchId: json['existing_batch_id'] as int?,
      currentStockStrips: (json['current_stock_strips'] as num?)?.toInt() ?? 0,
      warnings: (json['warnings'] as List<dynamic>?)?.map((e) => e.toString()).toList() ?? [],
      isSelected: (json['is_selected'] as bool?) ?? true,
    );
  }

  void recalculateLineTotal() {
    final rawCost = quantityStrips * purchaseRatePerStrip;
    final netCost = rawCost * (1.0 - (discountPercent / 100.0));
    final taxAmt = netCost * (gstRate / 100.0);
    lineTotal = double.parse((netCost + taxAmt).toStringAsFixed(2));
  }

  Map<String, dynamic> toImportJson() {
    return {
      'row_id': rowId,
      'medicine_name': medicineName.trim(),
      'company': company.trim(),
      'salt_composition': saltComposition.trim(),
      'hsn_code': hsnCode.trim().isEmpty ? '3004' : hsnCode.trim(),
      'dosage_form': dosageForm.trim().isEmpty ? 'Tablet' : dosageForm.trim(),
      'pack_size': packSize > 0 ? packSize : 10,
      'barcode': barcode.trim(),
      'batch_no': batchNo.trim(),
      'mfg_date': (mfgDate != null && mfgDate!.trim().isNotEmpty) ? mfgDate!.trim() : null,
      'expiry_date': expiryDate.trim(),
      'quantity_strips': quantityStrips,
      'free_strips': freeStrips,
      'purchase_rate_per_strip': purchaseRatePerStrip,
      'mrp_per_strip': mrpPerStrip,
      'selling_price_per_strip': sellingPricePerStrip,
      'discount_percent': discountPercent,
      'gst_rate': gstRate,
      'matched_medicine_id': matchedMedicineId,
    };
  }
}

class ScannedInvoiceResult {
  final bool success;
  final String filename;
  final String? tempFileId;
  final String? previewImageUrl;
  final ScannedInvoiceMetadata metadata;
  final ScannedInvoiceSummary summary;
  final List<ScannedInvoiceItem> items;

  ScannedInvoiceResult({
    required this.success,
    required this.filename,
    this.tempFileId,
    this.previewImageUrl,
    required this.metadata,
    required this.summary,
    required this.items,
  });

  factory ScannedInvoiceResult.fromJson(Map<String, dynamic> json) {
    final rawItems = (json['items'] as List<dynamic>?) ?? [];
    return ScannedInvoiceResult(
      success: (json['success'] as bool?) ?? true,
      filename: (json['filename'] as String?) ?? '',
      tempFileId: json['temp_file_id'] as String?,
      previewImageUrl: json['preview_image_url'] as String?,
      metadata: ScannedInvoiceMetadata.fromJson(
        (json['invoice_metadata'] as Map<String, dynamic>?) ?? {},
      ),
      summary: ScannedInvoiceSummary.fromJson(
        (json['summary'] as Map<String, dynamic>?) ?? {},
      ),
      items: rawItems
          .map((e) => ScannedInvoiceItem.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}
