import 'package:sqflite/sqflite.dart';
import 'package:path/path.dart';
import '../../models/medicine_model.dart';
import '../../models/sale_model.dart';

class LocalDbHelper {
  static final LocalDbHelper instance = LocalDbHelper._internal();
  static Database? _database;

  LocalDbHelper._internal();

  static Future<Database> getDatabase() => instance.database;

  Future<Database> get database async {
    if (_database != null) return _database!;
    _database = await _initDatabase();
    return _database!;
  }

  Future<Database> _initDatabase() async {
    final dbPath = await getDatabasesPath();
    final path = join(dbPath, 'pharmacare_mobile_local.db');

    return await openDatabase(
      path,
      version: 1,
      onCreate: (db, version) async {
        // Local medicines table
        await db.execute('''
          CREATE TABLE local_medicines (
            id INTEGER PRIMARY KEY,
            barcode TEXT UNIQUE,
            name TEXT,
            generic_name TEXT,
            manufacturer TEXT,
            category TEXT,
            dosage_form TEXT,
            schedule_type TEXT,
            units_per_strip INTEGER,
            gst_rate REAL,
            min_stock_alert INTEGER,
            rack_location TEXT
          )
        ''');

        // Local batches table
        await db.execute('''
          CREATE TABLE local_batches (
            id INTEGER PRIMARY KEY,
            medicine_id INTEGER,
            batch_no TEXT,
            expiry_date TEXT,
            purchase_rate_per_strip REAL,
            mrp_per_strip REAL,
            sale_rate_per_strip REAL,
            quantity_strips INTEGER,
            quantity_loose_units INTEGER,
            units_per_strip INTEGER,
            FOREIGN KEY (medicine_id) REFERENCES local_medicines (id)
          )
        ''');

        // Offline pending sales table
        await db.execute('''
          CREATE TABLE offline_sales (
            client_tx_id TEXT PRIMARY KEY,
            customer_name TEXT,
            customer_phone TEXT,
            doctor_name TEXT,
            doctor_reg_no TEXT,
            payment_mode TEXT,
            discount_amount REAL,
            grand_total REAL,
            created_at TEXT,
            sync_status TEXT DEFAULT 'PENDING'
          )
        ''');

        // Offline sale items
        await db.execute('''
          CREATE TABLE offline_sale_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            client_tx_id TEXT,
            medicine_id INTEGER,
            medicine_name TEXT,
            batch_id INTEGER,
            batch_no TEXT,
            expiry_date TEXT,
            unit_type TEXT,
            quantity INTEGER,
            unit_price REAL,
            discount_percent REAL,
            total_price REAL,
            FOREIGN KEY (client_tx_id) REFERENCES offline_sales (client_tx_id)
          )
        ''');

        // Sync metadata (tracks last_revision, server_url, etc.)
        await db.execute('''
          CREATE TABLE sync_meta (
            key TEXT PRIMARY KEY,
            value TEXT
          )
        ''');
      },
    );
  }

  // Sync Metadata
  Future<int> getLastSyncRevision() async {
    final db = await database;
    final res = await db.query('sync_meta', where: 'key = ?', whereArgs: ['last_sync_revision']);
    if (res.isNotEmpty) {
      return int.tryParse(res.first['value'] as String) ?? 0;
    }
    return 0;
  }

  Future<void> setLastSyncRevision(int rev) async {
    final db = await database;
    await db.insert(
      'sync_meta',
      {'key': 'last_sync_revision', 'value': rev.toString()},
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  // Full Bootstrap Save
  Future<void> saveFullMedicinesSnapshot(List<Medicine> medicines) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.delete('local_batches');
      await txn.delete('local_medicines');

      for (var med in medicines) {
        await txn.insert('local_medicines', med.toMap());
        for (var b in med.batches) {
          await txn.insert('local_batches', b.toMap());
        }
      }
    });
  }

  // Query local medicine by Barcode
  Future<Medicine?> getMedicineByBarcode(String barcode) async {
    final db = await database;
    final clean = barcode.trim();
    
    // 1. Direct match on barcode
    var medRows = await db.query(
      'local_medicines',
      where: 'barcode = ?',
      whereArgs: [clean],
    );

    // 2. Fallback: Stripping leading zero if 13-digit EAN padded
    if (medRows.isEmpty && clean.startsWith('0')) {
      medRows = await db.query(
        'local_medicines',
        where: 'barcode = ?',
        whereArgs: [clean.substring(1)],
      );
    }

    // 3. Fallback: Adding leading zero if 12-digit UPC/EAN
    if (medRows.isEmpty && clean.length == 12) {
      medRows = await db.query(
        'local_medicines',
        where: 'barcode = ?',
        whereArgs: ['0$clean'],
      );
    }

    // 4. Fallback: Check if barcode matches batch_no
    if (medRows.isEmpty) {
      final batchMatch = await db.query(
        'local_batches',
        where: 'batch_no = ?',
        whereArgs: [clean],
        limit: 1,
      );
      if (batchMatch.isNotEmpty) {
        final medId = batchMatch.first['medicine_id'];
        medRows = await db.query(
          'local_medicines',
          where: 'id = ?',
          whereArgs: [medId],
        );
      }
    }

    if (medRows.isEmpty) return null;
    final medMap = Map<String, dynamic>.from(medRows.first);

    // Fetch batches
    final batchRows = await db.query(
      'local_batches',
      where: 'medicine_id = ?',
      whereArgs: [medMap['id']],
      orderBy: 'expiry_date ASC',
    );

    medMap['batches'] = batchRows;
    return Medicine.fromJson(medMap);
  }

  // Search local medicines
  Future<List<Medicine>> searchMedicines(String query) async {
    final db = await database;
    final q = '%$query%';
    final medRows = await db.query(
      'local_medicines',
      where: 'name LIKE ? OR generic_name LIKE ? OR barcode LIKE ?',
      whereArgs: [q, q, q],
      limit: 30,
    );

    List<Medicine> results = [];
    for (var mRow in medRows) {
      final medMap = Map<String, dynamic>.from(mRow);
      final batchRows = await db.query(
        'local_batches',
        where: 'medicine_id = ?',
        whereArgs: [medMap['id']],
        orderBy: 'expiry_date ASC',
      );
      medMap['batches'] = batchRows;
      results.add(Medicine.fromJson(medMap));
    }
    return results;
  }

  // Save Offline Sale (Atomic local transaction)
  Future<void> saveOfflineSale(OfflineSaleInvoice invoice) async {
    final db = await database;
    await db.transaction((txn) async {
      await txn.insert('offline_sales', invoice.toLocalMap());
      for (var item in invoice.items) {
        await txn.insert('offline_sale_items', item.toLocalMap(invoice.clientTxId));

        // Deduct local batch inventory
        if (item.batchId != null) {
          final batches = await txn.query(
            'local_batches',
            where: 'id = ?',
            whereArgs: [item.batchId],
          );
          if (batches.isNotEmpty) {
            final b = batches.first;
            int strips = b['quantity_strips'] as int? ?? 0;
            int loose = b['quantity_loose_units'] as int? ?? 0;
            int packSize = b['units_per_strip'] as int? ?? 10;

            int neededLoose = item.unitType == 'STRIP' ? (item.quantity * packSize) : item.quantity;

            if (loose >= neededLoose) {
              loose -= neededLoose;
            } else {
              int fromStrips = neededLoose - loose;
              int stripsToBreak = (fromStrips + packSize - 1) ~/ packSize;
              strips = (strips >= stripsToBreak) ? (strips - stripsToBreak) : 0;
              loose = (loose + (stripsToBreak * packSize)) - neededLoose;
            }

            await txn.update(
              'local_batches',
              {'quantity_strips': strips, 'quantity_loose_units': loose},
              where: 'id = ?',
              whereArgs: [item.batchId],
            );
          }
        }
      }
    });
  }

  // Get Pending Offline Sales to push to desktop
  Future<List<OfflineSaleInvoice>> getPendingOfflineSales() async {
    final db = await database;
    final saleRows = await db.query(
      'offline_sales',
      where: 'sync_status = ?',
      whereArgs: ['PENDING'],
    );

    List<OfflineSaleInvoice> invoices = [];
    for (var s in saleRows) {
      final itemRows = await db.query(
        'offline_sale_items',
        where: 'client_tx_id = ?',
        whereArgs: [s['client_tx_id']],
      );

      final items = itemRows.map((it) {
        return OfflineCartItem(
          medicineId: it['medicine_id'] as int,
          medicineName: it['medicine_name'] as String? ?? '',
          batchId: it['batch_id'] as int?,
          batchNo: it['batch_no'] as String? ?? '',
          expiryDate: it['expiry_date'] as String? ?? '',
          unitType: it['unit_type'] as String? ?? 'STRIP',
          quantity: it['quantity'] as int,
          unitPrice: (it['unit_price'] as num).toDouble(),
          discountPercent: (it['discount_percent'] as num).toDouble(),
        );
      }).toList();

      invoices.add(OfflineSaleInvoice(
        clientTxId: s['client_tx_id'] as String,
        customerName: s['customer_name'] as String? ?? 'Walk-in Customer',
        customerPhone: s['customer_phone'] as String? ?? '',
        doctorName: s['doctor_name'] as String? ?? '',
        doctorRegNo: s['doctor_reg_no'] as String? ?? '',
        paymentMode: s['payment_mode'] as String? ?? 'CASH',
        discountAmount: (s['discount_amount'] as num?)?.toDouble() ?? 0.0,
        grandTotal: (s['grand_total'] as num).toDouble(),
        createdAt: s['created_at'] as String,
        syncStatus: s['sync_status'] as String,
        items: items,
      ));
    }
    return invoices;
  }

  Future<void> markSalesSynced(List<String> clientTxIds) async {
    final db = await database;
    for (var id in clientTxIds) {
      await db.update(
        'offline_sales',
        {'sync_status': 'SYNCED'},
        where: 'client_tx_id = ?',
        whereArgs: [id],
      );
    }
  }

  Future<int> getPendingSalesCount() async {
    final db = await database;
    final res = await db.rawQuery("SELECT COUNT(*) as cnt FROM offline_sales WHERE sync_status = 'PENDING'");
    return Sqflite.firstIntValue(res) ?? 0;
  }

  // Get medicines running low or empty before stock hits zero
  Future<List<Map<String, dynamic>>> getLowStockItems() async {
    final db = await database;
    final rows = await db.rawQuery('''
      SELECT
        m.id,
        m.name,
        m.generic_name,
        m.units_per_strip,
        COALESCE(m.min_stock_alert, 20) AS min_stock_alert,
        COALESCE(m.rack_location, '') AS rack_location,
        COALESCE(SUM((b.quantity_strips * COALESCE(b.units_per_strip, m.units_per_strip, 10)) + b.quantity_loose_units), 0) AS total_loose
      FROM local_medicines m
      LEFT JOIN local_batches b ON m.id = b.medicine_id
      GROUP BY m.id
      HAVING total_loose <= COALESCE(m.min_stock_alert, 20)
      ORDER BY (total_loose > 0), total_loose ASC
    ''');
    return rows.map((r) => Map<String, dynamic>.from(r)).toList();
  }
}
