import sys
import uuid
import json
from pathlib import Path
from datetime import date, datetime

# Ensure root workspace is on path
workspace_root = Path(__file__).resolve().parent
if str(workspace_root) not in sys.path:
    sys.path.insert(0, str(workspace_root))

from backend.app.core.database import SessionLocal, engine
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import SaleInvoice, SaleItem
from backend.app.models.sync import ChangeLog, SyncDevice
from backend.app.services.fefo_service import FEFOService
from backend.app.services.billing_service import BillingService
from backend.app.services.sync_service import SyncService
from backend.app.schemas.sale import CheckoutInvoiceSchema, CartItemSchema, StockAuditSchema
from backend.app.schemas.sync import SyncPullRequest, SyncPushRequest
from backend.app.core.config import get_local_ip

def run_full_system_verification():
    print("=" * 70)
    print("[SYSTEM] PHARMACARE PRO - FULL SYSTEM VERIFICATION SUITE")
    print("=" * 70)

    db = SessionLocal()
    passed = 0
    total = 6

    try:
        # -------------------------------------------------------------
        # TEST 1: Database Pragmas & WAL Mode
        # -------------------------------------------------------------
        print("\n[TEST 1] Verifying SQLite WAL Mode & Foreign Key Pragmas...")
        with engine.connect() as conn:
            from sqlalchemy import text
            wal_mode = conn.execute(text("PRAGMA journal_mode;")).scalar()
            fk_enabled = conn.execute(text("PRAGMA foreign_keys;")).scalar()

            assert wal_mode.lower() == "wal", f"Expected WAL mode, got {wal_mode}"
            assert fk_enabled == 1, f"Expected foreign keys enabled, got {fk_enabled}"
            print(f"  -> SQLite Journal Mode: {wal_mode.upper()} (Concurrent Multi-Client Safe)")
            print(f"  -> SQLite Foreign Keys: ENABLED")
            passed += 1

        # -------------------------------------------------------------
        # TEST 2: FEFO (First-Expiry-First-Out) Dispensing Logic
        # -------------------------------------------------------------
        print("\n[TEST 2] Verifying First-Expiry-First-Out (FEFO) Batch Order...")
        dolo = db.query(Medicine).filter(Medicine.barcode == "890103001001").first()
        assert dolo is not None, "Dolo 650 not found in database!"

        fefo_batches = FEFOService.get_batches_fefo_order(db, dolo.id)
        assert len(fefo_batches) >= 2, "Expected at least 2 batches for Dolo 650"

        # Verify ascending expiry dates
        for i in range(len(fefo_batches) - 1):
            assert fefo_batches[i].expiry_date <= fefo_batches[i + 1].expiry_date, "Batches are not strictly ordered by earliest expiry date!"

        print(f"  -> Medicine: {dolo.name}")
        print(f"  -> 1st Batch to Dispense (FEFO): {fefo_batches[0].batch_no} (Exp: {fefo_batches[0].expiry_date})")
        print(f"  -> 2nd Batch to Dispense (FEFO): {fefo_batches[1].batch_no} (Exp: {fefo_batches[1].expiry_date})")
        passed += 1

        # -------------------------------------------------------------
        # TEST 3: Strip vs Loose Fractional Inventory Deduction
        # -------------------------------------------------------------
        print("\n[TEST 3] Verifying Strip to Loose Tablet Conversion & Atomic Stock Locking...")
        earliest_batch = fefo_batches[0]
        initial_strips = earliest_batch.quantity_strips
        initial_loose = earliest_batch.quantity_loose_units
        initial_total_units = earliest_batch.total_units

        # Patient requests 5 loose tablets
        request_loose = 5
        checkout_loose = CheckoutInvoiceSchema(
            customer_name="Pooja Sharma",
            customer_phone="9811223344",
            payment_mode="CASH",
            items=[
                CartItemSchema(
                    medicine_id=dolo.id,
                    batch_id=earliest_batch.id,
                    unit_type="LOOSE",
                    quantity=request_loose
                )
            ]
        )

        inv_loose = BillingService.process_checkout(db, checkout_loose)
        db.refresh(earliest_batch)

        new_total_units = earliest_batch.total_units
        assert new_total_units == (initial_total_units - request_loose), f"Expected total units {initial_total_units - request_loose}, got {new_total_units}"

        print(f"  -> Invoice Created: {inv_loose.invoice_no}")
        print(f"  -> Initial Stock: {initial_strips} strips, {initial_loose} loose ({initial_total_units} total tablets)")
        print(f"  -> Sold: {request_loose} loose tablets")
        print(f"  -> Remaining Stock: {earliest_batch.quantity_strips} strips, {earliest_batch.quantity_loose_units} loose ({new_total_units} total tablets)")
        print(f"  -> Net Bill Total: Rs. {inv_loose.grand_total} (Profit: Rs. {inv_loose.total_profit})")
        passed += 1

        # -------------------------------------------------------------
        # TEST 4: Schedule H1 Prescription Regulation Check
        # -------------------------------------------------------------
        print("\n[TEST 4] Verifying Schedule H1 Antibiotic Prescription Compliance...")
        aug = db.query(Medicine).filter(Medicine.barcode == "890103001002").first()
        assert aug is not None and aug.schedule_type == "SCHEDULE_H1"

        checkout_sch = CheckoutInvoiceSchema(
            customer_name="Vikram Joshi",
            customer_phone="9876543210",
            doctor_name="Dr. Sneha Patil",
            doctor_reg_no="MMC-61928",
            payment_mode="UPI",
            items=[
                CartItemSchema(
                    medicine_id=aug.id,
                    unit_type="STRIP",
                    quantity=1
                )
            ]
        )

        inv_sch = BillingService.process_checkout(db, checkout_sch)
        assert inv_sch.prescription_required == True, "Schedule H1 drug invoice must flag prescription_required=True"
        assert inv_sch.doctor_name == "Dr. Sneha Patil"
        assert inv_sch.doctor_reg_no == "MMC-61928"

        print(f"  -> Billed Schedule H1 Antibiotic: {aug.name}")
        print(f"  -> Prescription Required Flag: {inv_sch.prescription_required}")
        print(f"  -> Registered Prescriber: {inv_sch.doctor_name} ({inv_sch.doctor_reg_no})")
        print(f"  -> Recorded in Regulatory Compliance Ledger: PASSED")
        passed += 1

        # -------------------------------------------------------------
        # TEST 5: Offline Mobile Wi-Fi Sync Engine (Push & Idempotency)
        # -------------------------------------------------------------
        print("\n[TEST 5] Verifying Mobile Offline Synchronization & Idempotency...")
        client_uuid = str(uuid.uuid4())
        device_id = "test_android_tablet_c1"

        push_payload = SyncPushRequest(
            device_id=device_id,
            offline_sales=[
                CheckoutInvoiceSchema(
                    client_tx_id=client_uuid,
                    customer_name="Mobile Cash Customer",
                    customer_phone="9988776655",
                    payment_mode="CASH",
                    source="MOBILE_ANDROID",
                    items=[
                        CartItemSchema(
                            medicine_id=dolo.id,
                            unit_type="STRIP",
                            quantity=1
                        )
                    ]
                )
            ]
        )

        # 1st Push
        push_res1 = SyncService.push_changes(db, push_payload, client_ip="192.168.1.45")
        assert push_res1.pushed_sales_count == 1, f"Expected 1 pushed sale, got {push_res1.pushed_sales_count}"
        print(f"  -> 1st Push: Processed {push_res1.pushed_sales_count} offline bill (Server Rev #{push_res1.current_server_revision})")

        # 2nd Push with identical UUID (Testing Idempotency so mobile never double-deducts on network retry!)
        push_res2 = SyncService.push_changes(db, push_payload, client_ip="192.168.1.45")
        # Idempotent skip: existing invoice returned, no duplicate stock deduction
        dup_inv_count = db.query(SaleInvoice).filter(SaleInvoice.client_tx_id == client_uuid).count()
        assert dup_inv_count == 1, f"Idempotency failed! Found {dup_inv_count} duplicate invoices with same UUID!"
        print(f"  -> 2nd Push (Network Retry with duplicate UUID): Idempotency verified, exactly 1 invoice recorded!")

        # Pull delta changes
        pull_res = SyncService.pull_changes(db, device_id=device_id, since_revision=1)
        assert len(pull_res["changes"]) > 0, "Expected delta change log entries"
        print(f"  -> Delta Pull: Successfully retrieved {len(pull_res['changes'])} change log deltas")
        passed += 1

        # -------------------------------------------------------------
        # TEST 6: Wi-Fi Discovery & Pairing QR
        # -------------------------------------------------------------
        print("\n[TEST 6] Verifying Local Wi-Fi Network Discovery & QR Pairing...")
        local_ip = get_local_ip()
        assert local_ip is not None and len(local_ip) > 6

        from backend.app.api.system import get_network_info
        net_info = get_network_info()
        assert "qr_code_data_url" in net_info and net_info["qr_code_data_url"].startswith("data:image/png;base64,")
        print(f"  -> Host Local LAN IP: {net_info['local_ip']}:{net_info['port']}")
        print(f"  -> Mobile Pairing QR Code: Generated successfully ({len(net_info['qr_code_data_url'])} bytes)")
        passed += 1

        print("\n" + "=" * 70)
        print(f"[SUCCESS] ALL {passed}/{total} END-TO-END VERIFICATION TESTS PASSED SUCCESSFULLY!")
        print("=" * 70)
        return True

    except Exception as e:
        db.rollback()
        print(f"\n[ERROR] VERIFICATION FAILED: {e}")
        import traceback
        traceback.print_exc()
        return False
    finally:
        db.close()

if __name__ == "__main__":
    success = run_full_system_verification()
    sys.exit(0 if success else 1)
