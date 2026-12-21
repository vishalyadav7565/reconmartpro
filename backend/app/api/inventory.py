from typing import Optional
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.audit import StockAuditLog
from backend.app.models.sync import ChangeLog
import json

router = APIRouter(prefix="/inventory", tags=["Inventory & Stock Management"])

class StockAdjustmentRequest(BaseModel):
    batch_id: int
    quantity_strips: int = Field(..., ge=0)
    quantity_loose_units: int = Field(default=0, ge=0)
    reason: str = Field(..., description="DAMAGED_STOCK, EXPIRED_DISPOSAL, PHYSICAL_RECONCILIATION")
    notes: Optional[str] = ""

class StockTransferRequest(BaseModel):
    batch_id: int
    from_counter: str = "Main Store"
    to_counter: str = "Counter 2"
    quantity_strips: int = Field(..., gt=0)
    notes: Optional[str] = ""

@router.get("/valuation")
def get_inventory_valuation(db: Session = Depends(get_db)):
    """
    Calculate exact inventory valuation at cost price vs at MRP retail value.
    Never combines batches losing price granularity.
    """
    batches = db.query(MedicineBatch).all()

    total_cost_value = 0.0
    total_mrp_value = 0.0
    total_sales_value = 0.0
    total_unopened_strips = 0
    total_loose_tablets = 0

    for b in batches:
        units_per_strip = b.medicine.units_per_strip if b.medicine and b.medicine.units_per_strip > 0 else 10
        cost_per_loose = b.purchase_rate_per_strip / units_per_strip
        mrp_per_loose = b.mrp_per_strip / units_per_strip
        sale_per_loose = b.sale_rate_per_strip / units_per_strip

        batch_cost = (b.quantity_strips * b.purchase_rate_per_strip) + (b.quantity_loose_units * cost_per_loose)
        batch_mrp = (b.quantity_strips * b.mrp_per_strip) + (b.quantity_loose_units * mrp_per_loose)
        batch_sale = (b.quantity_strips * b.sale_rate_per_strip) + (b.quantity_loose_units * sale_per_loose)

        total_cost_value += batch_cost
        total_mrp_value += batch_mrp
        total_sales_value += batch_sale
        total_unopened_strips += b.quantity_strips
        total_loose_tablets += b.quantity_loose_units

    total_active_medicines = db.query(Medicine).filter(Medicine.is_active == True).count()

    return {
        "total_cost_valuation": round(total_cost_value, 2),
        "total_mrp_valuation": round(total_mrp_value, 2),
        "total_sales_valuation": round(total_sales_value, 2),
        "unrealized_gross_margin": round(total_mrp_value - total_cost_value, 2),
        "total_unopened_strips": total_unopened_strips,
        "total_loose_tablets": total_loose_tablets,
        "total_active_medicines": total_active_medicines,
    }

@router.post("/adjust", status_code=200)
def adjust_stock(data: StockAdjustmentRequest, db: Session = Depends(get_db)):
    batch = db.query(MedicineBatch).filter(MedicineBatch.id == data.batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    med = batch.medicine
    units_per_strip = med.units_per_strip if med else 10
    prev_strips = batch.quantity_strips
    prev_loose = batch.quantity_loose_units

    prev_total = (prev_strips * units_per_strip) + prev_loose
    new_total = (data.quantity_strips * units_per_strip) + data.quantity_loose_units
    diff = new_total - prev_total

    batch.quantity_strips = data.quantity_strips
    batch.quantity_loose_units = data.quantity_loose_units

    audit = StockAuditLog(
        batch_id=batch.id,
        medicine_id=batch.medicine_id,
        previous_strips=prev_strips,
        previous_loose=prev_loose,
        audited_strips=data.quantity_strips,
        audited_loose=data.quantity_loose_units,
        difference_loose_units=diff,
        reason=f"[{data.reason}] {data.notes or ''}",
        audited_by="Pharmacist",
        device_source="DESKTOP"
    )
    db.add(audit)
    db.flush()

    db.add(ChangeLog(
        entity_type="BATCH",
        entity_id=str(batch.id),
        action="UPDATE",
        payload=json.dumps(batch.to_dict()),
        origin_device="DESKTOP"
    ))
    db.commit()
    db.refresh(batch)
    return {
        "status": "success",
        "batch": batch.to_dict(),
        "audit_id": audit.id,
        "difference_units": diff
    }

@router.post("/transfer")
def transfer_stock(data: StockTransferRequest, db: Session = Depends(get_db)):
    batch = db.query(MedicineBatch).filter(MedicineBatch.id == data.batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")

    if batch.quantity_strips < data.quantity_strips:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot transfer {data.quantity_strips} strips; only {batch.quantity_strips} strips available."
        )

    # In single-store multi-counter, stock transfer logs location movement
    audit = StockAuditLog(
        batch_id=batch.id,
        medicine_id=batch.medicine_id,
        previous_strips=batch.quantity_strips,
        previous_loose=batch.quantity_loose_units,
        audited_strips=batch.quantity_strips,
        audited_loose=batch.quantity_loose_units,
        difference_loose_units=0,
        reason=f"TRANSFER: {data.quantity_strips} strips from {data.from_counter} to {data.to_counter}. Notes: {data.notes or ''}",
        audited_by="Pharmacist",
        device_source="DESKTOP"
    )
    db.add(audit)
    db.commit()

    return {
        "status": "success",
        "message": f"Transferred {data.quantity_strips} strips of {batch.medicine.name} to {data.to_counter}"
    }

@router.get("/low-stock")
def get_low_stock(db: Session = Depends(get_db)):
    medicines = db.query(Medicine).filter(Medicine.is_active == True).all()
    low_stock = []
    for m in medicines:
        m_dict = m.to_dict()
        total_loose = m_dict["total_loose_units"]
        threshold = m.min_stock_alert or 0
        if total_loose <= threshold:
            if total_loose <= 0:
                m_dict["stock_status"] = "OUT_OF_STOCK"
            elif total_loose <= max(1, threshold // 2):
                m_dict["stock_status"] = "CRITICAL_LOW"
            else:
                m_dict["stock_status"] = "LOW_STOCK"
            low_stock.append(m_dict)
    low_stock.sort(key=lambda item: (item["total_loose_units"] > 0, item["total_loose_units"]))
    return low_stock

@router.get("/expiring-soon")
def get_expiring_soon(days: int = 90, db: Session = Depends(get_db)):
    cutoff = date.today() + timedelta(days=days)
    batches = (
        db.query(MedicineBatch)
        .filter(MedicineBatch.expiry_date <= cutoff)
        .order_by(MedicineBatch.expiry_date.asc())
        .all()
    )

    results = []
    for b in batches:
        if b.total_units <= 0:
            continue
        days_left = b.days_to_expiry
        if days_left < 0:
            urgency = "EXPIRED"
        elif days_left <= 30:
            urgency = "CRITICAL_30"
        elif days_left <= 60:
            urgency = "WARNING_60"
        else:
            urgency = "ATTENTION_90"

        b_dict = b.to_dict()
        b_dict["urgency"] = urgency
        results.append(b_dict)

    return results

@router.get("/audits")
def list_audits(limit: int = 50, db: Session = Depends(get_db)):
    audits = db.query(StockAuditLog).order_by(StockAuditLog.id.desc()).limit(limit).all()
    return [a.to_dict() for a in audits]
