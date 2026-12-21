import json
from datetime import datetime
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import SaleInvoice, Customer, Doctor
from backend.app.models.audit import StockAuditLog
from backend.app.models.sync import SyncDevice, ChangeLog
from backend.app.schemas.sync import SyncPullRequest, SyncPushRequest, SyncResponse
from backend.app.services.billing_service import BillingService

class SyncService:
    @staticmethod
    def get_max_revision(db: Session) -> int:
        max_rev = db.query(func.max(ChangeLog.revision)).scalar()
        return max_rev or 0

    @staticmethod
    def register_or_update_device(db: Session, device_id: str, device_name: str, ip: str) -> SyncDevice:
        dev = db.query(SyncDevice).filter(SyncDevice.device_id == device_id).first()
        if not dev:
            dev = SyncDevice(
                device_id=device_id,
                device_name=device_name,
                ip_address=ip,
                last_sync_at=datetime.utcnow()
            )
            db.add(dev)
        else:
            dev.device_name = device_name
            dev.ip_address = ip
            dev.last_sync_at = datetime.utcnow()
        db.commit()
        db.refresh(dev)
        return dev

    @staticmethod
    def pull_changes(db: Session, device_id: str, since_revision: int) -> Dict[str, Any]:
        """
        Send delta changes or full bootstrap snapshot to mobile device.
        """
        max_rev = SyncService.get_max_revision(db)

        if since_revision == 0:
            # Full initial bootstrap
            medicines = db.query(Medicine).filter(Medicine.is_active == True).all()
            return {
                "sync_mode": "FULL_BOOTSTRAP",
                "server_revision": max_rev,
                "medicines": [m.to_dict() for m in medicines],
                "changes": []
            }
        else:
            # Delta pull
            changes = (
                db.query(ChangeLog)
                .filter(ChangeLog.revision > since_revision)
                .order_by(ChangeLog.revision.asc())
                .limit(500)
                .all()
            )
            return {
                "sync_mode": "DELTA",
                "server_revision": max_rev,
                "changes": [c.to_dict() for c in changes]
            }

    @staticmethod
    def push_changes(db: Session, push_data: SyncPushRequest, client_ip: str) -> SyncResponse:
        errors = []
        pushed_sales = 0
        pushed_audits = 0

        # Register device update
        dev = SyncService.register_or_update_device(
            db, push_data.device_id, "Android Mobile Client", client_ip
        )

        # Process offline sales
        for sale_in in push_data.offline_sales:
            try:
                BillingService.process_checkout(db, sale_in)
                pushed_sales += 1
            except Exception as e:
                errors.append(f"Sale TX {sale_in.client_tx_id}: {str(e)}")

        # Process physical audits
        for audit_in in push_data.stock_audits:
            try:
                batch = db.query(MedicineBatch).filter(MedicineBatch.id == audit_in.batch_id).first()
                if not batch:
                    errors.append(f"Batch {audit_in.batch_id} not found for audit.")
                    continue

                med = batch.medicine
                prev_strips = batch.quantity_strips
                prev_loose = batch.quantity_loose_units
                units_per_strip = med.units_per_strip if med else 10

                prev_total = (prev_strips * units_per_strip) + prev_loose
                new_total = (audit_in.audited_strips * units_per_strip) + audit_in.audited_loose
                diff = new_total - prev_total

                batch.quantity_strips = audit_in.audited_strips
                batch.quantity_loose_units = audit_in.audited_loose

                audit_log = StockAuditLog(
                    batch_id=batch.id,
                    medicine_id=batch.medicine_id,
                    previous_strips=prev_strips,
                    previous_loose=prev_loose,
                    audited_strips=audit_in.audited_strips,
                    audited_loose=audit_in.audited_loose,
                    difference_loose_units=diff,
                    reason=audit_in.reason or "Mobile barcode shelf audit",
                    audited_by=audit_in.audited_by or "Mobile Pharmacist",
                    device_source="MOBILE_ANDROID"
                )
                db.add(audit_log)
                db.flush()

                # Log to sync changelog
                db.add(ChangeLog(
                    entity_type="BATCH",
                    entity_id=str(batch.id),
                    action="UPDATE",
                    payload=json.dumps(batch.to_dict()),
                    origin_device=push_data.device_id
                ))
                db.commit()
                pushed_audits += 1
            except Exception as e:
                db.rollback()
                errors.append(f"Audit batch {audit_in.batch_id}: {str(e)}")

        current_rev = SyncService.get_max_revision(db)
        dev.last_sync_revision = current_rev
        dev.last_sync_at = datetime.utcnow()
        db.commit()

        return SyncResponse(
            status="SUCCESS" if not errors else "PARTIAL_SUCCESS",
            current_server_revision=current_rev,
            pushed_sales_count=pushed_sales,
            pushed_audits_count=pushed_audits,
            errors=errors
        )
