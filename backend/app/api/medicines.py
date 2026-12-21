import json
from typing import Optional, List
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from backend.app.core.database import get_db
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sync import ChangeLog
from backend.app.schemas.medicine import (
    MedicineCreateSchema, MedicineUpdateSchema,
    BatchCreateSchema, BatchUpdateStockSchema
)

router = APIRouter(prefix="/medicines", tags=["Medicines & Inventory"])

@router.get("/batches/all")
def list_all_batches(
    search: Optional[str] = None,
    medicine_id: Optional[int] = None,
    supplier_id: Optional[int] = None,
    expired_only: bool = False,
    db: Session = Depends(get_db)
):
    """List all batches across all medicines for batch management and valuation."""
    query = db.query(MedicineBatch).join(Medicine)

    if medicine_id:
        query = query.filter(MedicineBatch.medicine_id == medicine_id)
    if supplier_id:
        query = query.filter(MedicineBatch.supplier_id == supplier_id)
    if expired_only:
        query = query.filter(MedicineBatch.expiry_date < date.today())
    if search:
        search_fmt = f"%{search.strip()}%"
        query = query.filter(
            or_(
                MedicineBatch.batch_no.ilike(search_fmt),
                Medicine.name.ilike(search_fmt),
                Medicine.generic_name.ilike(search_fmt)
            )
        )

    batches = query.order_by(MedicineBatch.expiry_date.asc()).all()
    return [b.to_dict() for b in batches]

@router.get("")
def list_medicines(
    search: Optional[str] = None,
    category: Optional[str] = None,
    schedule_type: Optional[str] = None,
    low_stock_only: bool = False,
    near_expiry_days: Optional[int] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Medicine).filter(Medicine.is_active == True)

    if search:
        search_fmt = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Medicine.name.ilike(search_fmt),
                Medicine.generic_name.ilike(search_fmt),
                Medicine.barcode.ilike(search_fmt),
                Medicine.manufacturer.ilike(search_fmt)
            )
        )

    if category:
        query = query.filter(Medicine.category == category)

    if schedule_type:
        query = query.filter(Medicine.schedule_type == schedule_type)

    medicines = query.order_by(Medicine.name.asc()).all()
    results = []

    for m in medicines:
        m_dict = m.to_dict()
        if low_stock_only and m_dict["total_loose_units"] > m.min_stock_alert:
            continue
        if near_expiry_days is not None:
            cutoff = date.today() + timedelta(days=near_expiry_days)
            has_near_expiry = any(
                b.expiry_date <= cutoff for b in m.batches if b.total_units > 0
            )
            if not has_near_expiry:
                continue
        results.append(m_dict)

    return results

@router.get("/barcode/{barcode}")
def get_by_barcode(barcode: str, db: Session = Depends(get_db)):
    """Fast lookup by 1D/2D barcode for POS scanner."""
    med = db.query(Medicine).filter(Medicine.barcode == barcode.strip(), Medicine.is_active == True).first()
    if not med:
        # Also check if any batch has this barcode
        raise HTTPException(status_code=404, detail=f"No medicine found with barcode '{barcode}'")
    return med.to_dict()

@router.get("/{medicine_id}")
def get_medicine(medicine_id: int, db: Session = Depends(get_db)):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")
    return med.to_dict()

@router.post("", status_code=201)
def create_medicine(data: MedicineCreateSchema, db: Session = Depends(get_db)):
    if data.default_discount_type == "PERCENT" and data.default_discount_value > 100:
        raise HTTPException(status_code=422, detail="Default discount percentage cannot exceed 100%.")
    # Check duplicate barcode
    existing = db.query(Medicine).filter(Medicine.barcode == data.barcode.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Medicine with barcode '{data.barcode}' already exists ({existing.name}).")

    med = Medicine(
        barcode=data.barcode.strip(),
        name=data.name.strip(),
        generic_name=data.generic_name.strip() if data.generic_name else "",
        manufacturer=data.manufacturer.strip() if data.manufacturer else "",
        category=data.category or "General",
        dosage_form=data.dosage_form or "Tablet",
        strength=data.strength or "",
        hsn_code=data.hsn_code or "3004",
        schedule_type=data.schedule_type or "GENERAL",
        units_per_strip=data.units_per_strip,
        gst_rate=data.gst_rate,
        default_discount_type=data.default_discount_type,
        default_discount_value=data.default_discount_value,
        min_stock_alert=data.min_stock_alert,
        rack_location=data.rack_location or ""
    )
    db.add(med)
    db.flush()

    if data.initial_batch:
        batch = MedicineBatch(
            medicine_id=med.id,
            batch_no=data.initial_batch.batch_no.strip(),
            mfg_date=data.initial_batch.mfg_date,
            expiry_date=data.initial_batch.expiry_date,
            purchase_rate_per_strip=data.initial_batch.purchase_rate_per_strip,
            mrp_per_strip=data.initial_batch.mrp_per_strip,
            sale_rate_per_strip=data.initial_batch.sale_rate_per_strip,
            quantity_strips=data.initial_batch.quantity_strips,
            quantity_loose_units=data.initial_batch.quantity_loose_units,
            supplier_id=data.initial_batch.supplier_id
        )
        db.add(batch)
        db.flush()

    # Append to ChangeLog for mobile delta sync
    change = ChangeLog(
        entity_type="MEDICINE",
        entity_id=str(med.id),
        action="INSERT",
        payload=json.dumps(med.to_dict()),
        origin_device="DESKTOP"
    )
    db.add(change)
    db.commit()
    db.refresh(med)
    return med.to_dict()

@router.put("/{medicine_id}")
def update_medicine(medicine_id: int, data: MedicineUpdateSchema, db: Session = Depends(get_db)):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")

    update_fields = data.model_dump(exclude_unset=True)
    discount_type = update_fields.get("default_discount_type", med.default_discount_type)
    discount_value = update_fields.get("default_discount_value", med.default_discount_value)
    if discount_type == "PERCENT" and discount_value > 100:
        raise HTTPException(status_code=422, detail="Default discount percentage cannot exceed 100%.")
    for field, val in update_fields.items():
        setattr(med, field, val)

    change = ChangeLog(
        entity_type="MEDICINE",
        entity_id=str(med.id),
        action="UPDATE",
        payload=json.dumps(med.to_dict()),
        origin_device="DESKTOP"
    )
    db.add(change)
    db.commit()
    db.refresh(med)
    return med.to_dict()

@router.post("/{medicine_id}/batches", status_code=201)
def add_batch(medicine_id: int, data: BatchCreateSchema, db: Session = Depends(get_db)):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found")

    # Check if batch_no already exists for this medicine
    existing = db.query(MedicineBatch).filter(
        MedicineBatch.medicine_id == medicine_id,
        MedicineBatch.batch_no == data.batch_no.strip()
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Batch '{data.batch_no}' already exists for this medicine.")

    batch = MedicineBatch(
        medicine_id=medicine_id,
        batch_no=data.batch_no.strip(),
        mfg_date=data.mfg_date,
        expiry_date=data.expiry_date,
        purchase_rate_per_strip=data.purchase_rate_per_strip,
        mrp_per_strip=data.mrp_per_strip,
        sale_rate_per_strip=data.sale_rate_per_strip,
        quantity_strips=data.quantity_strips,
        quantity_loose_units=data.quantity_loose_units,
        supplier_id=data.supplier_id
    )
    db.add(batch)
    db.flush()

    db.add(ChangeLog(
        entity_type="BATCH",
        entity_id=str(batch.id),
        action="INSERT",
        payload=json.dumps(batch.to_dict()),
        origin_device="DESKTOP"
    ))
    db.commit()
    db.refresh(batch)
    return batch.to_dict()

@router.put("/batches/{batch_id}")
def update_batch_stock(batch_id: int, data: BatchUpdateStockSchema, db: Session = Depends(get_db)):
    batch = db.query(MedicineBatch).filter(MedicineBatch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    if data.quantity_strips is not None:
        batch.quantity_strips = data.quantity_strips
    if data.quantity_loose_units is not None:
        batch.quantity_loose_units = data.quantity_loose_units

    db.add(ChangeLog(
        entity_type="BATCH",
        entity_id=str(batch.id),
        action="UPDATE",
        payload=json.dumps(batch.to_dict()),
        origin_device=data.device_source or "DESKTOP"
    ))
    db.commit()
    db.refresh(batch)
    return batch.to_dict()
