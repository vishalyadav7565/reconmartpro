from datetime import date
from typing import List, Tuple, Dict, Any
from sqlalchemy.orm import Session
from fastapi import HTTPException
from backend.app.models.medicine import Medicine, MedicineBatch

class FEFOService:
    @staticmethod
    def get_batches_fefo_order(db: Session, medicine_id: int, include_expired: bool = False) -> List[MedicineBatch]:
        """
        Retrieve batches for a medicine sorted strictly by Expiry Date (FEFO).
        Filters out zero-stock and (optionally) expired batches.
        """
        query = db.query(MedicineBatch).filter(MedicineBatch.medicine_id == medicine_id)
        if not include_expired:
            query = query.filter(MedicineBatch.expiry_date >= date.today())
        batches = query.order_by(MedicineBatch.expiry_date.asc()).all()
        # Filter batches that have actual stock (strips > 0 or loose > 0)
        return [b for b in batches if b.total_units > 0]

    @staticmethod
    def allocate_fefo_stock(
        db: Session,
        medicine: Medicine,
        requested_units: int,
        preferred_batch_id: int | None = None
    ) -> List[Dict[str, Any]]:
        """
        Automatically allocate stock from the earliest expiring batches (FEFO).
        If preferred_batch_id is specified, tries that first, then falls back to FEFO.
        Returns list of allocation plans: [{batch: MedicineBatch, loose_units_to_deduct: int}]
        """
        allocations = []
        remaining_needed = requested_units

        # If user explicitly picked a batch, check its available stock
        if preferred_batch_id:
            batch = db.query(MedicineBatch).filter(
                MedicineBatch.id == preferred_batch_id,
                MedicineBatch.medicine_id == medicine.id
            ).first()
            if batch and batch.total_units > 0:
                available = batch.total_units
                take = min(available, remaining_needed)
                allocations.append({"batch": batch, "units": take})
                remaining_needed -= take

        if remaining_needed > 0:
            # Query FEFO batches
            fefo_batches = FEFOService.get_batches_fefo_order(db, medicine.id)
            for b in fefo_batches:
                if preferred_batch_id and b.id == preferred_batch_id:
                    continue  # Already consumed from preferred batch
                if b.is_expired:
                    continue  # Never automatically allocate expired drugs
                
                available = b.total_units
                if available <= 0:
                    continue
                take = min(available, remaining_needed)
                allocations.append({"batch": b, "units": take})
                remaining_needed -= take
                if remaining_needed == 0:
                    break

        if remaining_needed > 0:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for '{medicine.name}'. Requested {requested_units} units, but only {requested_units - remaining_needed} available in unexpired batches."
            )

        return allocations
