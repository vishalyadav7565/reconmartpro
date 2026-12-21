from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.sync import SyncDevice
from backend.app.schemas.sync import SyncPullRequest, SyncPushRequest, SyncResponse
from backend.app.services.sync_service import SyncService

router = APIRouter(prefix="/sync", tags=["Mobile Synchronization"])

@router.get("/status")
def sync_status(db: Session = Depends(get_db)):
    max_rev = SyncService.get_max_revision(db)
    devices_count = db.query(SyncDevice).count()
    return {
        "status": "ONLINE",
        "current_server_revision": max_rev,
        "connected_devices_count": devices_count
    }

@router.post("/pull")
def pull_changes(req: SyncPullRequest, db: Session = Depends(get_db)):
    """
    Called by Android app to download latest changes since last known revision.
    """
    return SyncService.pull_changes(db, req.device_id, req.since_revision)

@router.post("/push", response_model=SyncResponse)
def push_changes(req: SyncPushRequest, request: Request, db: Session = Depends(get_db)):
    """
    Called by Android app to upload offline transactions and stock counts.
    """
    client_ip = request.client.host if request.client else "unknown"
    return SyncService.push_changes(db, req, client_ip)

@router.get("/devices")
def list_devices(db: Session = Depends(get_db)):
    devices = db.query(SyncDevice).order_by(SyncDevice.last_sync_at.desc()).all()
    return [d.to_dict() for d in devices]
