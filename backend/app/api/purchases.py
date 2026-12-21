import json
import os
import shutil
import uuid
import csv
import io
from pathlib import Path
from datetime import datetime, date
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.supplier import Supplier, PurchaseInvoice, PurchaseItem, SupplierPayment
from backend.app.models.returns import PurchaseReturn, PurchaseReturnItem
from backend.app.models.sync import ChangeLog
from backend.app.models.user import AuditLog
from backend.app.services.invoice_scanner_service import InvoiceScannerService

router = APIRouter(prefix="/purchases", tags=["Purchase Management & Suppliers"])

INVOICE_UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "uploads" / "invoices"
INVOICE_ARCHIVE_DIR = Path(__file__).resolve().parent.parent.parent / "invoices"
INVOICE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
INVOICE_ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)

class VerifiedInvoiceItem(BaseModel):
    row_id: Optional[int] = None
    medicine_name: str
    company: Optional[str] = "Pharma Manufacturer"
    salt_composition: Optional[str] = ""
    hsn_code: Optional[str] = "3004"
    dosage_form: Optional[str] = "Tablet"
    pack_size: int = 10
    barcode: Optional[str] = ""
    batch_no: str
    mfg_date: Optional[date] = None
    expiry_date: date
    quantity_strips: int = Field(..., gt=0)
    free_strips: int = Field(default=0, ge=0)
    purchase_rate_per_strip: float = Field(..., ge=0)
    mrp_per_strip: float = Field(..., ge=0)
    selling_price_per_strip: float = Field(..., ge=0)
    discount_percent: float = Field(default=0.0, ge=0)
    gst_rate: float = Field(default=12.0, ge=0)
    matched_medicine_id: Optional[int] = None

class VerifiedInvoiceImport(BaseModel):
    supplier_name: str
    supplier_id: Optional[int] = None
    gstin: Optional[str] = ""
    dl_number: Optional[str] = ""
    supplier_invoice_no: str
    invoice_date: date
    grand_total: float = Field(..., ge=0)
    paid_amount: float = Field(default=0.0, ge=0)
    payment_mode: str = "BANK_TRANSFER"
    temp_file_id: Optional[str] = None
    force_import: bool = False
    items: List[VerifiedInvoiceItem]

class PurchaseItemIn(BaseModel):
    medicine_id: int
    batch_no: str
    mfg_date: Optional[date] = None
    expiry_date: date
    quantity_strips: int = Field(..., gt=0)
    free_strips: int = Field(default=0, ge=0)
    cost_per_strip: float = Field(..., ge=0)
    mrp_per_strip: float = Field(..., ge=0)
    selling_price_per_strip: float = Field(..., ge=0)
    gst_rate: float = Field(default=12.0, ge=0)
    discount_percent: float = Field(default=0.0, ge=0)

class PurchaseInvoiceCreate(BaseModel):
    supplier_id: int
    supplier_invoice_no: Optional[str] = ""
    invoice_date: Optional[date] = None
    paid_amount: float = Field(default=0.0, ge=0)
    payment_mode: str = Field(default="BANK_TRANSFER")
    notes: Optional[str] = ""
    items: List[PurchaseItemIn]

class SupplierPaymentCreate(BaseModel):
    supplier_id: int
    purchase_id: Optional[int] = None
    amount: float = Field(..., gt=0)
    payment_mode: str = Field(default="BANK_TRANSFER")
    reference_no: Optional[str] = ""
    notes: Optional[str] = ""

class PurchaseReturnItemIn(BaseModel):
    medicine_id: int
    batch_id: int
    quantity_strips: int = Field(..., gt=0)
    unit_cost: float = Field(..., ge=0)

class PurchaseReturnCreate(BaseModel):
    supplier_id: int
    purchase_id: Optional[int] = None
    reason: Optional[str] = "Defective / Near Expiry Return"
    items: List[PurchaseReturnItemIn]

class SupplierCreate(BaseModel):
    name: str
    contact_person: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    gstin: Optional[str] = ""
    dl_number: Optional[str] = ""
    address: Optional[str] = ""

# --- Suppliers Endpoints ---
@router.get("/suppliers")
def list_suppliers(db: Session = Depends(get_db)):
    suppliers = db.query(Supplier).order_by(Supplier.name.asc()).all()
    return [s.to_dict() for s in suppliers]

@router.post("/suppliers", status_code=201)
def create_supplier(data: SupplierCreate, db: Session = Depends(get_db)):
    supp = Supplier(
        name=data.name.strip(),
        contact_person=data.contact_person.strip() if data.contact_person else "",
        phone=data.phone.strip() if data.phone else "",
        email=data.email.strip() if data.email else "",
        gstin=data.gstin.strip() if data.gstin else "",
        dl_number=data.dl_number.strip() if data.dl_number else "",
        address=data.address.strip() if data.address else "",
    )
    db.add(supp)
    db.commit()
    db.refresh(supp)
    return supp.to_dict()

# --- Purchase Invoices Endpoints ---
@router.post("/invoices", status_code=201)
def create_purchase_invoice(data: PurchaseInvoiceCreate, db: Session = Depends(get_db)):
    supplier = db.query(Supplier).filter(Supplier.id == data.supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")

    if not data.items:
        raise HTTPException(status_code=400, detail="Cannot create purchase invoice without items")

    # Generate sequential Purchase No
    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"PUR-{today_str}-"
    last_pur = db.query(PurchaseInvoice).filter(PurchaseInvoice.purchase_no.like(f"{prefix}%")).order_by(PurchaseInvoice.id.desc()).first()
    seq = (int(last_pur.purchase_no.split("-")[-1]) + 1) if last_pur else 1
    purchase_no = f"{prefix}{seq:04d}"

    total_amount = 0.0
    total_tax = 0.0
    purchase_items = []

    for item_in in data.items:
        med = db.query(Medicine).filter(Medicine.id == item_in.medicine_id).first()
        if not med:
            raise HTTPException(status_code=404, detail=f"Medicine id {item_in.medicine_id} not found")

        # Item cost calculation
        raw_cost = item_in.quantity_strips * item_in.cost_per_strip
        item_discount = raw_cost * (item_in.discount_percent / 100.0)
        net_cost = raw_cost - item_discount
        tax = net_cost * (item_in.gst_rate / 100.0)
        item_total = net_cost + tax

        total_amount += item_total
        total_tax += tax

        # Check or Create Batch in Inventory
        batch = db.query(MedicineBatch).filter(
            MedicineBatch.medicine_id == med.id,
            MedicineBatch.batch_no == item_in.batch_no.strip()
        ).first()

        total_added_strips = item_in.quantity_strips + item_in.free_strips

        if batch:
            # Increment existing batch stock
            batch.quantity_strips += total_added_strips
            batch.purchase_rate_per_strip = item_in.cost_per_strip
            batch.mrp_per_strip = item_in.mrp_per_strip
            batch.sale_rate_per_strip = item_in.selling_price_per_strip
            batch.expiry_date = item_in.expiry_date
        else:
            # Create new batch
            batch = MedicineBatch(
                medicine_id=med.id,
                batch_no=item_in.batch_no.strip(),
                mfg_date=item_in.mfg_date,
                expiry_date=item_in.expiry_date,
                purchase_rate_per_strip=item_in.cost_per_strip,
                mrp_per_strip=item_in.mrp_per_strip,
                sale_rate_per_strip=item_in.selling_price_per_strip,
                quantity_strips=total_added_strips,
                quantity_loose_units=0,
                supplier_id=supplier.id
            )
            db.add(batch)

        db.flush()

        # Log change to SyncChangeLog for mobile terminals
        db.add(ChangeLog(
            entity_type="BATCH",
            entity_id=str(batch.id),
            action="UPDATE",
            payload=json.dumps(batch.to_dict()),
            origin_device="DESKTOP"
        ))

        p_item = PurchaseItem(
            medicine_id=med.id,
            batch_no=item_in.batch_no.strip(),
            mfg_date=item_in.mfg_date,
            expiry_date=item_in.expiry_date,
            quantity_strips=item_in.quantity_strips,
            free_strips=item_in.free_strips,
            cost_per_strip=item_in.cost_per_strip,
            mrp_per_strip=item_in.mrp_per_strip,
            selling_price_per_strip=item_in.selling_price_per_strip,
            gst_rate=item_in.gst_rate,
            discount_percent=item_in.discount_percent,
            total_cost=round(item_total, 2)
        )
        purchase_items.append(p_item)

    # Determine payment status
    paid = min(data.paid_amount, total_amount)
    if paid >= total_amount:
        p_status = "PAID"
    elif paid > 0:
        p_status = "PARTIAL"
    else:
        p_status = "DUE"

    pur_invoice = PurchaseInvoice(
        purchase_no=purchase_no,
        supplier_id=supplier.id,
        supplier_invoice_no=data.supplier_invoice_no or "",
        invoice_date=data.invoice_date or date.today(),
        total_amount=round(total_amount, 2),
        tax_amount=round(total_tax, 2),
        paid_amount=round(paid, 2),
        payment_status=p_status,
        payment_mode=data.payment_mode,
        notes=data.notes or ""
    )
    pur_invoice.items = purchase_items
    db.add(pur_invoice)
    db.flush()

    # Record payment entry if paid > 0
    if paid > 0:
        payment = SupplierPayment(
            supplier_id=supplier.id,
            purchase_id=pur_invoice.id,
            amount=paid,
            payment_mode=data.payment_mode,
            reference_no=f"Initial payment on {purchase_no}"
        )
        db.add(payment)

    db.commit()
    db.refresh(pur_invoice)
    return pur_invoice.to_dict()

@router.get("/invoices")
def list_purchase_invoices(
    supplier_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    query = db.query(PurchaseInvoice)
    if supplier_id:
        query = query.filter(PurchaseInvoice.supplier_id == supplier_id)
    invoices = query.order_by(PurchaseInvoice.id.desc()).limit(limit).all()
    return [inv.to_dict() for inv in invoices]

@router.post("/payments", status_code=201)
def record_supplier_payment(data: SupplierPaymentCreate, db: Session = Depends(get_db)):
    supplier = db.query(Supplier).filter(Supplier.id == data.supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")

    payment = SupplierPayment(
        supplier_id=supplier.id,
        purchase_id=data.purchase_id,
        amount=data.amount,
        payment_mode=data.payment_mode,
        reference_no=data.reference_no or "",
        notes=data.notes or ""
    )
    db.add(payment)

    if data.purchase_id:
        pur = db.query(PurchaseInvoice).filter(PurchaseInvoice.id == data.purchase_id).first()
        if pur:
            pur.paid_amount = round(min(pur.total_amount, pur.paid_amount + data.amount), 2)
            pur.payment_status = "PAID" if pur.paid_amount >= pur.total_amount else "PARTIAL"
    else:
        # Allocate payment chronologically across supplier's unpaid/partial invoices
        remaining = float(data.amount)
        unpaid_invoices = (
            db.query(PurchaseInvoice)
            .filter(
                PurchaseInvoice.supplier_id == supplier.id,
                PurchaseInvoice.paid_amount < PurchaseInvoice.total_amount
            )
            .order_by(PurchaseInvoice.invoice_date.asc(), PurchaseInvoice.id.asc())
            .all()
        )
        for pur in unpaid_invoices:
            if remaining <= 0:
                break
            due = max(0.0, pur.total_amount - pur.paid_amount)
            applied = min(due, remaining)
            pur.paid_amount = round(pur.paid_amount + applied, 2)
            pur.payment_status = "PAID" if pur.paid_amount >= pur.total_amount else "PARTIAL"
            remaining = round(remaining - applied, 2)

    db.commit()
    db.refresh(payment)
    return payment.to_dict()

# --- Purchase Returns ---
@router.post("/returns", status_code=201)
def create_purchase_return(data: PurchaseReturnCreate, db: Session = Depends(get_db)):
    supplier = db.query(Supplier).filter(Supplier.id == data.supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")

    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"PRET-{today_str}-"
    last_ret = db.query(PurchaseReturn).filter(PurchaseReturn.return_no.like(f"{prefix}%")).order_by(PurchaseReturn.id.desc()).first()
    seq = (int(last_ret.return_no.split("-")[-1]) + 1) if last_ret else 1
    return_no = f"{prefix}{seq:04d}"

    total_refund = 0.0
    return_items = []

    for it in data.items:
        batch = db.query(MedicineBatch).filter(MedicineBatch.id == it.batch_id).first()
        if not batch:
            raise HTTPException(status_code=404, detail=f"Batch {it.batch_id} not found")

        if batch.quantity_strips < it.quantity_strips:
            raise HTTPException(status_code=400, detail=f"Cannot return {it.quantity_strips} strips; only {batch.quantity_strips} strips available in batch {batch.batch_no}")

        # Deduct inventory from batch
        batch.quantity_strips -= it.quantity_strips
        item_total = it.quantity_strips * it.unit_cost
        total_refund += item_total

        r_item = PurchaseReturnItem(
            medicine_id=batch.medicine_id,
            batch_id=batch.id,
            medicine_name=batch.medicine.name if batch.medicine else "",
            batch_no=batch.batch_no,
            quantity_strips=it.quantity_strips,
            unit_cost=it.unit_cost,
            total_refund=item_total
        )
        return_items.append(r_item)

        # Log change to SyncChangeLog
        db.add(ChangeLog(
            entity_type="BATCH",
            entity_id=str(batch.id),
            action="UPDATE",
            payload=json.dumps(batch.to_dict()),
            origin_device="DESKTOP"
        ))

    pret = PurchaseReturn(
        return_no=return_no,
        purchase_id=data.purchase_id,
        supplier_id=supplier.id,
        supplier_name=supplier.name,
        total_refund_amount=round(total_refund, 2),
        reason=data.reason or "Defective/Expired batch return",
        handled_by="Store Manager"
    )
    pret.items = return_items
    db.add(pret)
    db.commit()
    db.refresh(pret)
    return pret.to_dict()

@router.get("/returns")
def list_purchase_returns(db: Session = Depends(get_db)):
    returns = db.query(PurchaseReturn).order_by(PurchaseReturn.id.desc()).all()
    return [r.to_dict() for r in returns]

# --- OCR Invoice Scanner & Automatic Import Endpoints ---

@router.post("/scan-invoice")
async def scan_invoice(
    file: UploadFile = File(...),
    enhance: bool = Form(True),
    rotate_deg: int = Form(0),
    db: Session = Depends(get_db)
):
    """
    Offline Automatic Purchase Invoice Scanner.
    Extracts all fields: medicines, batches, quantities, expiry, rates, GST, supplier metadata.
    """
    try:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")

        # Save temporary file for later import archiving
        temp_file_id = str(uuid.uuid4())
        safe_filename = f"{temp_file_id}_{file.filename}"
        temp_file_path = INVOICE_UPLOAD_DIR / safe_filename
        with open(temp_file_path, "wb") as f:
            f.write(content)

        # Run extraction & database matching
        result = InvoiceScannerService.process_invoice(
            file_bytes=content,
            filename=file.filename,
            db=db,
            enhance=enhance,
            rotate_deg=rotate_deg
        )
        result["temp_file_id"] = temp_file_id

        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"OCR Extraction failed: {str(e)}")

@router.post("/import-verified", status_code=201)
def import_verified_invoice(data: VerifiedInvoiceImport, db: Session = Depends(get_db)):
    """
    One-Click Atomic Wholesale Purchase Import.
    Saves supplier invoice, matches/creates medicines, updates/creates batches,
    updates stock, records payables, archives invoice file, and syncs to mobile devices.
    """
    if not data.items:
        raise HTTPException(status_code=400, detail="Cannot import invoice with zero medicine items.")

    # 1. Match or Create Supplier
    supplier = None
    if data.supplier_id:
        supplier = db.query(Supplier).filter(Supplier.id == data.supplier_id).first()
    
    if not supplier and data.gstin:
        supplier = db.query(Supplier).filter(Supplier.gstin.ilike(data.gstin.strip())).first()

    if not supplier and data.supplier_name:
        supplier = db.query(Supplier).filter(Supplier.name.ilike(data.supplier_name.strip())).first()

    if not supplier:
        # Auto-create new Supplier
        supplier = Supplier(
            name=data.supplier_name.strip() if data.supplier_name else "Wholesale Pharma Distributor",
            gstin=data.gstin.strip() if data.gstin else "",
            dl_number=data.dl_number.strip() if data.dl_number else "",
            phone="",
            balance_due=0.0
        )
        db.add(supplier)
        db.flush()

    # 2. Duplicate Invoice Detection
    if data.supplier_invoice_no:
        existing_inv = db.query(PurchaseInvoice).filter(
            PurchaseInvoice.supplier_id == supplier.id,
            PurchaseInvoice.supplier_invoice_no.ilike(data.supplier_invoice_no.strip())
        ).first()
        if existing_inv and not data.force_import:
            raise HTTPException(
                status_code=409,
                detail=f"Duplicate Invoice: Invoice #{data.supplier_invoice_no} from '{supplier.name}' was already imported on {existing_inv.invoice_date} (Purchase Ref: {existing_inv.purchase_no})."
            )

    # 3. Generate Sequential Purchase Order No
    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"PUR-{today_str}-"
    last_pur = db.query(PurchaseInvoice).filter(PurchaseInvoice.purchase_no.like(f"{prefix}%")).order_by(PurchaseInvoice.id.desc()).first()
    seq = (int(last_pur.purchase_no.split("-")[-1]) + 1) if last_pur else 1
    purchase_no = f"{prefix}{seq:04d}"

    # 4. Archive Invoice File (if temporary file exists)
    archived_file_path = ""
    if data.temp_file_id:
        for f in INVOICE_UPLOAD_DIR.glob(f"{data.temp_file_id}_*"):
            dest_name = f"{purchase_no}_{f.name[len(data.temp_file_id)+1:]}"
            dest_path = INVOICE_ARCHIVE_DIR / dest_name
            shutil.move(str(f), str(dest_path))
            archived_file_path = str(dest_path)
            break

    # 5. Process Medicine Line Items (Atomic Inventory Update)
    total_amount = 0.0
    total_tax = 0.0
    purchase_items = []
    new_medicines_count = 0
    updated_batches_count = 0
    new_batches_count = 0

    for item_in in data.items:
        med = None
        # Check matched medicine
        if item_in.matched_medicine_id:
            med = db.query(Medicine).filter(Medicine.id == item_in.matched_medicine_id).first()

        if not med:
            # Check by exact name or barcode
            clean_name = item_in.medicine_name.strip()
            med = db.query(Medicine).filter(Medicine.name.ilike(clean_name)).first()

        if not med:
            # Create New Medicine Master Record
            # Generate unique barcode if not present
            barcode_str = item_in.barcode.strip() if item_in.barcode else f"890{datetime.now().strftime('%m%d%H%M')}{len(purchase_items):02d}"
            # Ensure unique barcode
            existing_barcode = db.query(Medicine).filter(Medicine.barcode == barcode_str).first()
            if existing_barcode:
                barcode_str = f"890{uuid.uuid4().int % 1000000000:09d}"

            med = Medicine(
                barcode=barcode_str,
                name=clean_name,
                generic_name=item_in.salt_composition.strip() if item_in.salt_composition else "",
                brand=clean_name,
                manufacturer=item_in.company.strip() if item_in.company else "Pharma Manufacturer",
                category="General",
                dosage_form=item_in.dosage_form or "Tablet",
                strength="",
                hsn_code=item_in.hsn_code or "3004",
                schedule_type="GENERAL",
                unit="Strips",
                units_per_strip=item_in.pack_size if item_in.pack_size > 0 else 10,
                gst_rate=item_in.gst_rate,
                min_stock_alert=20,
                rack_location="Main Rack",
                is_active=True
            )
            db.add(med)
            db.flush()
            new_medicines_count += 1

            # Log sync change for new medicine
            db.add(ChangeLog(
                entity_type="MEDICINE",
                entity_id=str(med.id),
                action="INSERT",
                payload=json.dumps(med.to_dict()),
                origin_device="DESKTOP"
            ))

        # Item Cost & Tax Math
        raw_cost = item_in.quantity_strips * item_in.purchase_rate_per_strip
        item_discount = raw_cost * (item_in.discount_percent / 100.0)
        net_cost = raw_cost - item_discount
        tax = net_cost * (item_in.gst_rate / 100.0)
        item_total = net_cost + tax

        total_amount += item_total
        total_tax += tax

        # Batch Management
        batch_no_clean = item_in.batch_no.strip()
        batch = db.query(MedicineBatch).filter(
            MedicineBatch.medicine_id == med.id,
            MedicineBatch.batch_no == batch_no_clean
        ).first()

        total_strips_added = item_in.quantity_strips + item_in.free_strips

        if batch:
            # Update existing batch quantity without duplicate batch records
            batch.quantity_strips += total_strips_added
            batch.purchase_rate_per_strip = item_in.purchase_rate_per_strip
            batch.mrp_per_strip = item_in.mrp_per_strip
            batch.sale_rate_per_strip = item_in.selling_price_per_strip
            batch.expiry_date = item_in.expiry_date
            if item_in.mfg_date:
                batch.mfg_date = item_in.mfg_date
            updated_batches_count += 1
        else:
            # Create new batch record
            batch = MedicineBatch(
                medicine_id=med.id,
                batch_no=batch_no_clean,
                mfg_date=item_in.mfg_date,
                expiry_date=item_in.expiry_date,
                purchase_rate_per_strip=item_in.purchase_rate_per_strip,
                mrp_per_strip=item_in.mrp_per_strip,
                sale_rate_per_strip=item_in.selling_price_per_strip,
                quantity_strips=total_strips_added,
                quantity_loose_units=0,
                supplier_id=supplier.id
            )
            db.add(batch)
            new_batches_count += 1

        db.flush()

        # Log change to SyncChangeLog for mobile devices
        db.add(ChangeLog(
            entity_type="BATCH",
            entity_id=str(batch.id),
            action="UPDATE",
            payload=json.dumps(batch.to_dict()),
            origin_device="DESKTOP"
        ))

        # Create Purchase Item Line
        p_item = PurchaseItem(
            medicine_id=med.id,
            batch_no=batch_no_clean,
            mfg_date=item_in.mfg_date,
            expiry_date=item_in.expiry_date,
            quantity_strips=item_in.quantity_strips,
            free_strips=item_in.free_strips,
            cost_per_strip=item_in.purchase_rate_per_strip,
            mrp_per_strip=item_in.mrp_per_strip,
            selling_price_per_strip=item_in.selling_price_per_strip,
            gst_rate=item_in.gst_rate,
            discount_percent=item_in.discount_percent,
            total_cost=round(item_total, 2)
        )
        purchase_items.append(p_item)

    # 6. Save Purchase Invoice
    final_grand_total = data.grand_total if data.grand_total > 0 else round(total_amount, 2)
    p_status = "PAID" if data.paid_amount >= final_grand_total else ("PARTIAL" if data.paid_amount > 0 else "DUE")

    invoice = PurchaseInvoice(
        purchase_no=purchase_no,
        supplier_id=supplier.id,
        supplier_invoice_no=data.supplier_invoice_no.strip(),
        invoice_date=data.invoice_date,
        total_amount=round(final_grand_total, 2),
        tax_amount=round(total_tax, 2),
        discount_amount=0.0,
        paid_amount=data.paid_amount,
        payment_status=p_status,
        payment_mode=data.payment_mode,
        invoice_file_path=archived_file_path,
        notes=f"Auto-imported via Purchase Invoice OCR Scanner. {len(data.items)} medicine lines."
    )
    invoice.items = purchase_items
    db.add(invoice)
    db.flush()

    # Record supplier payment if partial/full paid
    if data.paid_amount > 0:
        pay = SupplierPayment(
            supplier_id=supplier.id,
            purchase_id=invoice.id,
            amount=data.paid_amount,
            payment_mode=data.payment_mode,
            reference_no=f"PAY-{purchase_no}",
            payment_date=data.invoice_date,
            notes="Initial payment during invoice import."
        )
        db.add(pay)

    # 7. Audit Log
    db.add(AuditLog(
        username="admin",
        action="IMPORT_PURCHASE",
        entity_type="PURCHASE_INVOICE",
        entity_id=purchase_no,
        details=f"OCR Imported Purchase Bill #{data.supplier_invoice_no} from {supplier.name}. Added {len(data.items)} items ({new_medicines_count} new medicines, {new_batches_count} new batches, {updated_batches_count} batches restocked)."
    ))

    # Commit all changes in a single atomic transaction
    db.commit()
    db.refresh(invoice)

    return {
        "success": True,
        "message": "Invoice imported successfully into inventory!",
        "purchase_no": invoice.purchase_no,
        "purchase_id": invoice.id,
        "supplier_name": supplier.name,
        "supplier_invoice_no": invoice.supplier_invoice_no,
        "grand_total": invoice.total_amount,
        "total_medicines_imported": len(purchase_items),
        "new_medicines_created": new_medicines_count,
        "new_batches_created": new_batches_count,
        "batches_restocked": updated_batches_count,
        "archived_invoice_file": archived_file_path
    }

@router.get("/invoices/{invoice_id}/download-invoice-file")
def download_invoice_file(invoice_id: int, db: Session = Depends(get_db)):
    """Serve the archived original invoice image or PDF file."""
    inv = db.query(PurchaseInvoice).filter(PurchaseInvoice.id == invoice_id).first()
    if not inv or not inv.invoice_file_path:
        raise HTTPException(status_code=404, detail="No archived invoice file found for this purchase.")
    
    file_path = Path(inv.invoice_file_path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Archived invoice file is missing from disk.")

    media_type = "application/pdf" if file_path.suffix.lower() == ".pdf" else "image/jpeg"
    return FileResponse(path=str(file_path), filename=file_path.name, media_type=media_type)

@router.get("/export-csv")
def export_purchases_csv(db: Session = Depends(get_db)):
    """Export purchase invoices and item lines to CSV."""
    invoices = db.query(PurchaseInvoice).order_by(PurchaseInvoice.id.desc()).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Purchase No", "Supplier Name", "Supplier Invoice No", "Invoice Date",
        "Medicine Name", "Batch No", "Expiry Date", "Qty (Strips)", "Free",
        "PTR Rate", "MRP", "GST %", "Line Total", "Invoice Total", "Payment Status"
    ])

    for inv in invoices:
        supp_name = inv.supplier.name if inv.supplier else "N/A"
        for it in inv.items:
            writer.writerow([
                inv.purchase_no,
                supp_name,
                inv.supplier_invoice_no,
                inv.invoice_date.isoformat() if inv.invoice_date else "",
                it.medicine.name if it.medicine else "",
                it.batch_no,
                it.expiry_date.isoformat() if it.expiry_date else "",
                it.quantity_strips,
                it.free_strips,
                it.cost_per_strip,
                it.mrp_per_strip,
                it.gst_rate,
                it.total_cost,
                inv.total_amount,
                inv.payment_status
            ])

    output.seek(0)
    filename = f"purchases_export_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

