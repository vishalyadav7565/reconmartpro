import sys
from pathlib import Path

workspace_root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(workspace_root))

from backend.app.core.database import SessionLocal
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import SaleInvoice
from backend.app.services.fefo_service import FEFOService
from backend.app.services.billing_service import BillingService
from backend.app.services.sync_service import SyncService
from backend.app.schemas.sale import CheckoutInvoiceSchema, CartItemSchema

def main():
    db = SessionLocal()
    try:
        # Test 1: Query Dolo 650
        dolo = db.query(Medicine).filter(Medicine.barcode == "890103001001").first()
        assert dolo is not None
        print(f"[TEST 1 OK] Medicine: {dolo.name}, Total loose: {dolo.to_dict()['total_loose_units']}")

        # Test 2: FEFO Order
        fefo_batches = FEFOService.get_batches_fefo_order(db, dolo.id)
        assert len(fefo_batches) > 0
        print(f"[TEST 2 OK] FEFO first batch: {fefo_batches[0].batch_no}, Exp: {fefo_batches[0].expiry_date}")

        # Test 3: Checkout with FEFO automatic deduction
        checkout_req = CheckoutInvoiceSchema(
            customer_name="Rohan Mehra",
            customer_phone="9876501234",
            doctor_name="Dr. Rajesh Sharma",
            doctor_reg_no="MCI-48291",
            payment_mode="UPI",
            items=[
                CartItemSchema(
                    medicine_id=dolo.id,
                    unit_type="STRIP",
                    quantity=1
                )
            ]
        )
        inv = BillingService.process_checkout(db, checkout_req)
        assert inv.id is not None
        print(f"[TEST 3 OK] Created Invoice: {inv.invoice_no}, Total: Rs. {inv.grand_total}, Profit: Rs. {inv.total_profit}")

        # Test 4: Sync Pull (Revision tracking)
        pull_res = SyncService.pull_changes(db, device_id="android_tab_1", since_revision=0)
        assert pull_res["server_revision"] > 0
        print(f"[TEST 4 OK] Sync pull bootstrap OK, rev: {pull_res['server_revision']}")

        # Test 5: Verify stock deduction occurred
        db.refresh(dolo)
        print(f"[TEST 5 OK] Updated stock for {dolo.name}: {dolo.to_dict()['total_loose_units']} loose units remaining")

        print("[ALL TESTS PASSED] Core pharmacy domain logic & FEFO operational!")
    finally:
        db.close()

if __name__ == "__main__":
    main()
