import json
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.medicine import MedicineBatch
from backend.app.models.sale import SaleInvoice, SaleItem
from backend.app.models.returns import SalesReturn, SalesReturnItem
from backend.app.models.sync import ChangeLog
from backend.app.models.user import AuditLog

router = APIRouter(prefix="/sales-returns", tags=["Sales Returns"])

class SalesReturnItemIn(BaseModel):
    medicine_id: int
    batch_id: int
    quantity: int = Field(..., gt=0)
    unit_type: str = Field(default="STRIP") # STRIP or LOOSE
    unit_refund_price: float = Field(..., ge=0)

class SalesReturnCreate(BaseModel):
    invoice_id: int
    reason: Optional[str] = "Customer Return"
    items: List[SalesReturnItemIn]

@router.post("", status_code=201)
def process_sales_return(data: SalesReturnCreate, db: Session = Depends(get_db)):
    invoice = db.query(SaleInvoice).filter(SaleInvoice.id == data.invoice_id).first()
    if not invoice:
        raise HTTPException(status_code=404, detail="Sale invoice not found")

    today_str = datetime.now().strftime("%Y%m%d")
    prefix = f"SRET-{today_str}-"
    last_ret = db.query(SalesReturn).filter(SalesReturn.return_no.like(f"{prefix}%")).order_by(SalesReturn.id.desc()).first()
    seq = (int(last_ret.return_no.split("-")[-1]) + 1) if last_ret else 1
    return_no = f"{prefix}{seq:04d}"

    total_refund = 0.0
    return_items = []

    for it in data.items:
        batch = db.query(MedicineBatch).filter(MedicineBatch.id == it.batch_id).first()
        if not batch:
            raise HTTPException(status_code=404, detail=f"Batch {it.batch_id} not found")

        med = batch.medicine
        pack_size = med.units_per_strip if med else 10

        # Restock into batch
        if it.unit_type.upper() == "STRIP":
            batch.quantity_strips += it.quantity
        else:
            batch.quantity_loose_units += it.quantity
            # Re-normalize if loose exceeds pack size
            if batch.quantity_loose_units >= pack_size:
                extra_strips = batch.quantity_loose_units // pack_size
                batch.quantity_strips += extra_strips
                batch.quantity_loose_units = batch.quantity_loose_units % pack_size

        item_refund = it.quantity * it.unit_refund_price
        total_refund += item_refund

        r_item = SalesReturnItem(
            medicine_id=batch.medicine_id,
            batch_id=batch.id,
            medicine_name=med.name if med else "",
            batch_no=batch.batch_no,
            quantity=it.quantity,
            unit_type=it.unit_type.upper(),
            unit_refund_price=it.unit_refund_price,
            total_refund=item_refund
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

    sret = SalesReturn(
        return_no=return_no,
        invoice_id=invoice.id,
        invoice_no=invoice.invoice_no,
        customer_name=invoice.customer_name,
        total_refund_amount=round(total_refund, 2),
        reason=data.reason or "Customer returned items",
        handled_by="Pharmacist"
    )
    sret.items = return_items
    db.add(sret)

    invoice.status = "RETURNED" if total_refund >= invoice.grand_total else "PARTIAL_RETURN"

    db.commit()
    db.refresh(sret)
    return sret.to_dict()

@router.get("")
def list_sales_returns(db: Session = Depends(get_db)):
    returns = db.query(SalesReturn).order_by(SalesReturn.id.desc()).all()
    return [r.to_dict() for r in returns]
