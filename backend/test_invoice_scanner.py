import sys
from pathlib import Path

workspace_root = Path(__file__).resolve().parent.parent
venv_site_packages = workspace_root / "venv" / "Lib" / "site-packages"
if venv_site_packages.exists() and str(venv_site_packages) not in sys.path:
    sys.path.insert(0, str(venv_site_packages))
if str(workspace_root) not in sys.path:
    sys.path.insert(0, str(workspace_root))

from datetime import date, datetime
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

from backend.app.core.database import SessionLocal, engine, Base
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.supplier import Supplier, PurchaseInvoice
from backend.app.services.invoice_scanner_service import InvoiceScannerService
from backend.app.api.purchases import VerifiedInvoiceImport, VerifiedInvoiceItem, import_verified_invoice

def create_synthetic_pharma_invoice(output_path: Path):
    """Generate a clean synthetic Indian wholesale pharma tax invoice image."""
    width, height = 1200, 1600
    img = Image.new("RGB", (width, height), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)

    try:
        font_large = ImageFont.truetype("arial.ttf", 26)
        font_med = ImageFont.truetype("arial.ttf", 18)
        font_bold = ImageFont.truetype("arialbd.ttf", 18)
        font_small = ImageFont.truetype("arial.ttf", 14)
    except Exception:
        font_large = font_med = font_bold = font_small = ImageFont.load_default()

    # Outer border
    draw.rectangle([(20, 20), (width - 20, height - 20)], outline=(30, 41, 59), width=2)

    # Header Box
    draw.text((40, 40), "APOLLO WHOLESALE PHARMA DISTRIBUTORS LTD", fill=(15, 23, 42), font=font_large)
    draw.text((40, 80), "Plot 45, MIDC Industrial Area, Andheri East, Mumbai - 400093", fill=(71, 85, 105), font=font_small)
    draw.text((40, 105), "GSTIN: 27AAACA1234F1Z1  |  D.L. No: MH-MZ2-45812 / 21B", fill=(15, 23, 42), font=font_bold)
    draw.text((40, 130), "Contact: +91 98201 12345  |  Email: orders@apollopharmadist.com", fill=(71, 85, 105), font=font_small)

    # Invoice Details Right Side
    draw.rectangle([(width - 380, 35), (width - 35, 155)], outline=(203, 213, 225), width=1)
    draw.text((width - 365, 45), "TAX INVOICE", fill=(15, 23, 42), font=font_bold)
    draw.text((width - 365, 75), "Invoice No: INV-2026-901", fill=(37, 99, 235), font=font_bold)
    draw.text((width - 365, 105), f"Date: {date.today().strftime('%d/%m/%Y')}", fill=(15, 23, 42), font=font_med)
    draw.text((width - 365, 130), "Payment Mode: BANK TRANSFER", fill=(71, 85, 105), font=font_small)

    # Divider
    draw.line([(20, 175), (width - 20, 175)], fill=(30, 41, 59), width=2)

    # Table Header
    y = 200
    draw.rectangle([(25, y), (width - 25, y + 35)], fill=(241, 245, 249), outline=(203, 213, 225))
    headers = [
        ("Item Description", 40),
        ("Pack", 340),
        ("Batch", 420),
        ("Exp Date", 540),
        ("Qty", 650),
        ("Rate", 730),
        ("MRP", 830),
        ("GST%", 930),
        ("Amount", 1030)
    ]
    for title, x in headers:
        draw.text((x, y + 8), title, fill=(15, 23, 42), font=font_bold)

    # Line Items
    items = [
        ("Dolo 650 Tablet", "15'S", "DL2026A", "12/28", "20", "22.50", "33.50", "12%", "450.00"),
        ("Augmentin 625 Duo", "10'S", "AG625X", "10/27", "15", "135.00", "204.00", "12%", "2025.00"),
        ("Pantocid 40 Tab", "15'S", "P4098", "05/27", "25", "98.00", "155.00", "12%", "2450.00")
    ]

    y = 250
    for item in items:
        draw.text((40, y), item[0], fill=(15, 23, 42), font=font_med)
        draw.text((340, y), item[1], fill=(71, 85, 105), font=font_med)
        draw.text((420, y), item[2], fill=(15, 23, 42), font=font_bold)
        draw.text((540, y), item[3], fill=(15, 23, 42), font=font_med)
        draw.text((650, y), item[4], fill=(15, 23, 42), font=font_bold)
        draw.text((730, y), item[5], fill=(15, 23, 42), font=font_med)
        draw.text((830, y), item[6], fill=(15, 23, 42), font=font_med)
        draw.text((930, y), item[7], fill=(71, 85, 105), font=font_med)
        draw.text((1030, y), item[8], fill=(15, 23, 42), font=font_bold)
        y += 45
        draw.line([(25, y - 5), (width - 25, y - 5)], fill=(241, 245, 249), width=1)

    # Footer Totals
    y_tot = 500
    draw.rectangle([(width - 380, y_tot), (width - 25, y_tot + 140)], fill=(248, 250, 252), outline=(203, 213, 225))
    draw.text((width - 360, y_tot + 15), "Subtotal: Rs. 4925.00", fill=(15, 23, 42), font=font_med)
    draw.text((width - 360, y_tot + 45), "CGST 6%: Rs. 295.50", fill=(71, 85, 105), font=font_small)
    draw.text((width - 360, y_tot + 70), "SGST 6%: Rs. 295.50", fill=(71, 85, 105), font=font_small)
    draw.text((width - 360, y_tot + 100), "GRAND TOTAL: Rs. 5516.00", fill=(30, 64, 175), font=font_bold)

    img.save(str(output_path), "JPEG", quality=95)
    print(f"Created synthetic invoice image: {output_path}")

def run_tests():
    print("=" * 65)
    print("TEST: WHOLESALE PURCHASE INVOICE - AUTOMATIC OCR IMPORT")
    print("=" * 65)

    test_invoice_path = workspace_root / "backend" / "test_invoice_sample.jpg"
    create_synthetic_pharma_invoice(test_invoice_path)

    db = SessionLocal()
    try:
        # 1. Test OCR Extraction
        with open(test_invoice_path, "rb") as f:
            file_bytes = f.read()

        print("\n[STEP 1] Running RapidOCR & Table Parsing...")
        result = InvoiceScannerService.process_invoice(
            file_bytes=file_bytes,
            filename="test_invoice_sample.jpg",
            db=db,
            enhance=True,
            rotate_deg=0
        )

        meta = result["invoice_metadata"]
        items = result["items"]

        print(f"  -> Detected Supplier: {meta['supplier_name']} (GSTIN: {meta['gstin']})")
        print(f"  -> Invoice No: {meta['supplier_invoice_no']} | Date: {meta['invoice_date']}")
        print(f"  -> Grand Total: Rs. {meta['grand_total']}")
        print(f"  -> Extracted Items Count: {len(items)}")

        assert len(items) >= 2, f"Expected at least 2 items, got {len(items)}"
        for it in items:
            print(f"     * [{it['match_status']}] {it['medicine_name']} | Batch: {it['batch_no']} | Exp: {it['expiry_date']} | Qty: {it['quantity_strips']} | Rate: {it['purchase_rate_per_strip']}")

        # 2. Test Atomic Verified Import
        print("\n[STEP 2] Testing Atomic Import Execution...")
        verified_items = [
            VerifiedInvoiceItem(
                row_id=it["row_id"],
                medicine_name=it["medicine_name"],
                company=it["company"],
                dosage_form=it["dosage_form"],
                pack_size=it["pack_size"],
                batch_no=it["batch_no"],
                expiry_date=date.fromisoformat(it["expiry_date"]),
                quantity_strips=it["quantity_strips"],
                free_strips=it["free_strips"],
                purchase_rate_per_strip=it["purchase_rate_per_strip"],
                mrp_per_strip=it["mrp_per_strip"],
                selling_price_per_strip=it["selling_price_per_strip"],
                gst_rate=it["gst_rate"],
                discount_percent=it["discount_percent"],
                matched_medicine_id=it["matched_medicine_id"]
            )
            for it in items
        ]

        import_payload = VerifiedInvoiceImport(
            supplier_name=meta["supplier_name"],
            supplier_id=meta["supplier_id"],
            gstin=meta["gstin"],
            dl_number=meta["dl_number"],
            supplier_invoice_no=meta["supplier_invoice_no"],
            invoice_date=date.fromisoformat(meta["invoice_date"]),
            grand_total=meta["grand_total"],
            paid_amount=0.0,
            payment_mode="BANK_TRANSFER",
            force_import=True,
            items=verified_items
        )

        import_res = import_verified_invoice(import_payload, db=db)
        print("  -> Import Result:", import_res["message"])
        print(f"  -> Purchase No: {import_res['purchase_no']} | Total Items: {import_res['total_medicines_imported']}")
        print(f"  -> New Medicines: {import_res['new_medicines_created']} | New Batches: {import_res['new_batches_created']} | Restocked: {import_res['batches_restocked']}")

        # 3. Verify Database Changes
        print("\n[STEP 3] Verifying Database Consistency...")
        pur_inv = db.query(PurchaseInvoice).filter(PurchaseInvoice.purchase_no == import_res["purchase_no"]).first()
        assert pur_inv is not None, "Purchase invoice not saved!"
        assert len(pur_inv.items) == len(verified_items), "Mismatch in saved items count!"
        print(f"  -> Purchase invoice #{pur_inv.purchase_no} confirmed in SQLite.")
        print(f"  -> Total Invoice Amount: Rs. {pur_inv.total_amount}")

        print("\n" + "=" * 65)
        print("[SUCCESS] ALL TESTS PASSED SUCCESSFULLY!")
        print("=" * 65)

    finally:
        db.close()
        if test_invoice_path.exists():
            test_invoice_path.unlink()

if __name__ == "__main__":
    run_tests()
