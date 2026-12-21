class Medicine {
  final int id;
  final String barcode;
  final String name;
  final String genericName;
  final String manufacturer;
  final String category;
  final String dosageForm;
  final String scheduleType;
  final int unitsPerStrip;
  final double gstRate;
  final int minStockAlert;
  final String rackLocation;
  final List<MedicineBatch> batches;

  Medicine({
    required this.id,
    required this.barcode,
    required this.name,
    this.genericName = '',
    this.manufacturer = '',
    this.category = 'General',
    this.dosageForm = 'Tablet',
    this.scheduleType = 'GENERAL',
    this.unitsPerStrip = 10,
    this.gstRate = 12.0,
    this.minStockAlert = 20,
    this.rackLocation = '',
    this.batches = const [],
  });

  int get totalLooseUnits =>
      batches.fold(0, (sum, b) => sum + b.totalUnits);

  int get totalStrips => unitsPerStrip > 0 ? totalLooseUnits ~/ unitsPerStrip : 0;
  int get remainingLoose => unitsPerStrip > 0 ? totalLooseUnits % unitsPerStrip : 0;

  factory Medicine.fromJson(Map<String, dynamic> json) {
    return Medicine(
      id: json['id'] as int,
      barcode: json['barcode'] as String? ?? '',
      name: json['name'] as String? ?? '',
      genericName: json['generic_name'] as String? ?? '',
      manufacturer: json['manufacturer'] as String? ?? '',
      category: json['category'] as String? ?? 'General',
      dosageForm: json['dosage_form'] as String? ?? 'Tablet',
      scheduleType: json['schedule_type'] as String? ?? 'GENERAL',
      unitsPerStrip: json['units_per_strip'] as int? ?? 10,
      gstRate: (json['gst_rate'] as num?)?.toDouble() ?? 12.0,
      minStockAlert: json['min_stock_alert'] as int? ?? 20,
      rackLocation: json['rack_location'] as String? ?? '',
      batches: (json['batches'] as List<dynamic>?)
              ?.map((b) => MedicineBatch.fromJson(b as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'barcode': barcode,
      'name': name,
      'generic_name': genericName,
      'manufacturer': manufacturer,
      'category': category,
      'dosage_form': dosageForm,
      'schedule_type': scheduleType,
      'units_per_strip': unitsPerStrip,
      'gst_rate': gstRate,
      'min_stock_alert': minStockAlert,
      'rack_location': rackLocation,
    };
  }
}

class MedicineBatch {
  final int id;
  final int medicineId;
  final String batchNo;
  final String expiryDate;
  final double purchaseRatePerStrip;
  final double mrpPerStrip;
  final double saleRatePerStrip;
  final int quantityStrips;
  final int quantityLooseUnits;
  final int unitsPerStrip;

  MedicineBatch({
    required this.id,
    required this.medicineId,
    required this.batchNo,
    required this.expiryDate,
    required this.purchaseRatePerStrip,
    required this.mrpPerStrip,
    required this.saleRatePerStrip,
    required this.quantityStrips,
    required this.quantityLooseUnits,
    this.unitsPerStrip = 10,
  });

  int get totalUnits => (quantityStrips * unitsPerStrip) + quantityLooseUnits;

  double get saleRatePerLooseUnit =>
      unitsPerStrip > 0 ? (saleRatePerStrip / unitsPerStrip) : 0.0;

  factory MedicineBatch.fromJson(Map<String, dynamic> json) {
    return MedicineBatch(
      id: json['id'] as int,
      medicineId: json['medicine_id'] as int? ?? 0,
      batchNo: json['batch_no'] as String? ?? '',
      expiryDate: json['expiry_date'] as String? ?? '',
      purchaseRatePerStrip: (json['purchase_rate_per_strip'] as num?)?.toDouble() ?? 0.0,
      mrpPerStrip: (json['mrp_per_strip'] as num?)?.toDouble() ?? 0.0,
      saleRatePerStrip: (json['sale_rate_per_strip'] as num?)?.toDouble() ?? 0.0,
      quantityStrips: json['quantity_strips'] as int? ?? 0,
      quantityLooseUnits: json['quantity_loose_units'] as int? ?? 0,
      unitsPerStrip: json['units_per_strip'] as int? ?? 10,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'medicine_id': medicineId,
      'batch_no': batchNo,
      'expiry_date': expiryDate,
      'purchase_rate_per_strip': purchaseRatePerStrip,
      'mrp_per_strip': mrpPerStrip,
      'sale_rate_per_strip': saleRatePerStrip,
      'quantity_strips': quantityStrips,
      'quantity_loose_units': quantityLooseUnits,
      'units_per_strip': unitsPerStrip,
    };
  }
}
