class OfflineCartItem {
  final int medicineId;
  final String medicineName;
  final int? batchId;
  final String batchNo;
  final String expiryDate;
  final String unitType; // 'STRIP' or 'LOOSE'
  int quantity;
  final double unitPrice;
  final double discountPercent;

  OfflineCartItem({
    required this.medicineId,
    required this.medicineName,
    this.batchId,
    this.batchNo = '',
    this.expiryDate = '',
    this.unitType = 'STRIP',
    required this.quantity,
    required this.unitPrice,
    this.discountPercent = 0.0,
  });

  double get totalPrice {
    final raw = unitPrice * quantity;
    final disc = raw * (discountPercent / 100.0);
    return raw - disc;
  }

  Map<String, dynamic> toJson() {
    return {
      'medicine_id': medicineId,
      'batch_id': batchId,
      'unit_type': unitType,
      'quantity': quantity,
      'discount_percent': discountPercent,
    };
  }

  Map<String, dynamic> toLocalMap(String clientTxId) {
    return {
      'client_tx_id': clientTxId,
      'medicine_id': medicineId,
      'medicine_name': medicineName,
      'batch_id': batchId,
      'batch_no': batchNo,
      'expiry_date': expiryDate,
      'unit_type': unitType,
      'quantity': quantity,
      'unit_price': unitPrice,
      'discount_percent': discountPercent,
      'total_price': totalPrice,
    };
  }
}

class OfflineSaleInvoice {
  final String clientTxId;
  final String customerName;
  final String customerPhone;
  final String doctorName;
  final String doctorRegNo;
  final String paymentMode;
  final double discountAmount;
  final double grandTotal;
  final String createdAt;
  String syncStatus; // 'PENDING' or 'SYNCED'
  final List<OfflineCartItem> items;

  OfflineSaleInvoice({
    required this.clientTxId,
    this.customerName = 'Walk-in Customer',
    this.customerPhone = '',
    this.doctorName = '',
    this.doctorRegNo = '',
    this.paymentMode = 'CASH',
    this.discountAmount = 0.0,
    required this.grandTotal,
    required this.createdAt,
    this.syncStatus = 'PENDING',
    this.items = const [],
  });

  Map<String, dynamic> toApiJson() {
    return {
      'client_tx_id': clientTxId,
      'customer_name': customerName,
      'customer_phone': customerPhone,
      'doctor_name': doctorName,
      'doctor_reg_no': doctorRegNo,
      'payment_mode': paymentMode,
      'discount_amount': discountAmount,
      'source': 'MOBILE_ANDROID',
      'items': items.map((i) => i.toJson()).toList(),
    };
  }

  Map<String, dynamic> toLocalMap() {
    return {
      'client_tx_id': clientTxId,
      'customer_name': customerName,
      'customer_phone': customerPhone,
      'doctor_name': doctorName,
      'doctor_reg_no': doctorRegNo,
      'payment_mode': paymentMode,
      'discount_amount': discountAmount,
      'grand_total': grandTotal,
      'created_at': createdAt,
      'sync_status': syncStatus,
    };
  }
}
