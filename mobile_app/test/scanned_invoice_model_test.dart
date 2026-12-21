import 'package:flutter_test/flutter_test.dart';
import 'package:pharmacare_mobile/models/scanned_invoice_model.dart';

void main() {
  group('ScannedInvoiceResult parsing & math', () {
    test('parses backend /purchases/scan-invoice JSON cleanly', () {
      final json = {
        'success': true,
        'filename': 'bill.jpg',
        'temp_file_id': 'tmp-123',
        'preview_image_url': 'data:image/jpeg;base64,abc',
        'invoice_metadata': {
          'supplier_name': 'Apex Pharma Distributors',
          'supplier_id': 4,
          'gstin': '27ABCDE1234F1Z5',
          'dl_number': 'MH-20B-1234',
          'supplier_invoice_no': 'INV-9988',
          'invoice_date': '2026-11-28',
          'grand_total': 1120.0,
          'is_duplicate': false,
          'duplicate_message': '',
        },
        'summary': {
          'total_items': 1,
          'matched_existing_items': 1,
          'new_product_items': 0,
          'calculated_subtotal': 1120.0,
        },
        'items': [
          {
            'row_id': 1,
            'medicine_name': 'DOLO 650',
            'company': 'Micro Labs',
            'salt_composition': 'Paracetamol 650mg',
            'hsn_code': '3004',
            'dosage_form': 'Tablet',
            'pack_size': 15,
            'batch_no': 'DL650A',
            'mfg_date': '2026-06-01',
            'expiry_date': '2028-05-31',
            'quantity_strips': 10,
            'free_strips': 1,
            'purchase_rate_per_strip': 100.0,
            'mrp_per_strip': 140.0,
            'selling_price_per_strip': 140.0,
            'discount_percent': 0.0,
            'gst_rate': 12.0,
            'line_total': 1120.0,
            'ocr_confidence': 94.5,
            'match_status': 'EXACT_MATCH',
            'matched_medicine_id': 7,
            'matched_medicine_name': 'Dolo 650',
            'batch_action': 'UPDATE_EXISTING',
            'existing_batch_id': 21,
            'current_stock_strips': 30,
            'warnings': [],
            'is_selected': true,
          }
        ],
      };

      final parsed = ScannedInvoiceResult.fromJson(json);

      expect(parsed.success, isTrue);
      expect(parsed.tempFileId, 'tmp-123');
      expect(parsed.metadata.supplierName, 'Apex Pharma Distributors');
      expect(parsed.metadata.supplierId, 4);
      expect(parsed.metadata.supplierInvoiceNo, 'INV-9988');
      expect(parsed.items.length, 1);

      final item = parsed.items.first;
      expect(item.medicineName, 'DOLO 650');
      expect(item.batchNo, 'DL650A');
      expect(item.quantityStrips, 10);
      expect(item.freeStrips, 1);
      expect(item.matchStatus, 'EXACT_MATCH');
      expect(item.matchedMedicineId, 7);

      final importJson = item.toImportJson();
      expect(importJson['medicine_name'], 'DOLO 650');
      expect(importJson['quantity_strips'], 10);
      expect(importJson['purchase_rate_per_strip'], 100.0);
      expect(importJson['matched_medicine_id'], 7);
    });

    test('recalculateLineTotal applies discount and GST accurately', () {
      final item = ScannedInvoiceItem(
        rowId: 1,
        medicineName: 'PAN 40',
        batchNo: 'P40',
        expiryDate: '2028-01-31',
        quantityStrips: 10,
        purchaseRatePerStrip: 100.0,
        discountPercent: 10.0,
        gstRate: 12.0,
      );

      item.recalculateLineTotal();
      // 10 * 100 = 1000; 10% disc -> 900; + 12% GST -> 1008.0
      expect(item.lineTotal, 1008.0);
    });
  });
}
