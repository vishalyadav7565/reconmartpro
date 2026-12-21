import json
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Text, DateTime, Boolean, Index
)
from backend.app.core.database import Base

class SyncDevice(Base):
    __tablename__ = "sync_devices"

    device_id = Column(String(64), primary_key=True)
    device_name = Column(String(100), nullable=False, default="Android Client")
    ip_address = Column(String(50), default="")
    last_sync_revision = Column(Integer, default=0)
    last_sync_at = Column(DateTime, default=datetime.utcnow)
    is_authorized = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "device_id": self.device_id,
            "device_name": self.device_name,
            "ip_address": self.ip_address,
            "last_sync_revision": self.last_sync_revision,
            "last_sync_at": self.last_sync_at.isoformat() if self.last_sync_at else None,
            "is_authorized": self.is_authorized,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }

class ChangeLog(Base):
    """
    Monotonic revision log for bi-directional synchronization.
    Every database mutation appends a revision here so mobile devices can
    pull exact deltas since their last sync revision.
    """
    __tablename__ = "sync_change_log"

    revision = Column(Integer, primary_key=True, autoincrement=True, index=True)
    entity_type = Column(String(50), nullable=False, index=True)  # MEDICINE, BATCH, SALE, AUDIT
    entity_id = Column(String(64), nullable=False, index=True)
    action = Column(String(20), nullable=False)                  # INSERT, UPDATE, DELETE
    payload = Column(Text, nullable=False)                       # JSON serialized state
    origin_device = Column(String(64), default="DESKTOP")
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    def to_dict(self):
        return {
            "revision": self.revision,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "action": self.action,
            "payload": json.loads(self.payload) if self.payload else {},
            "origin_device": self.origin_device,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None
        }
