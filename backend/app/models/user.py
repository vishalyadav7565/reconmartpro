import hashlib
import json
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, ForeignKey, Text
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

def hash_password(password: str) -> str:
    """Secure SHA-256 with salt for standalone offline pharmacy deployment."""
    salt = "pharmacare_salt_2026"
    return hashlib.sha256((password + salt).encode('utf-8')).hexdigest()

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(128), nullable=False)
    full_name = Column(String(100), default="")
    role = Column(String(20), default="STAFF")  # OWNER or STAFF
    permissions_json = Column(Text, default='{"pos":true,"stock_check":true,"purchases":false,"pnl":false,"staff_mgmt":false}')
    is_active = Column(Boolean, default=True)
    active_device_id = Column(String(120), nullable=True)
    active_device_name = Column(String(150), nullable=True)
    active_session_token = Column(String(128), nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    def verify_password(self, password: str) -> bool:
        return self.password_hash == hash_password(password)

    def to_dict(self):
        return {
            "id": self.id,
            "username": self.username,
            "full_name": self.full_name,
            "role": self.role,
            "permissions": json.loads(self.permissions_json) if self.permissions_json else {},
            "is_active": self.is_active,
            "active_device_id": self.active_device_id,
            "active_device_name": self.active_device_name,
            "is_logged_in": bool(self.active_session_token and self.active_device_id),
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    username = Column(String(50), default="system")
    action = Column(String(50), nullable=False, index=True) # LOGIN, SALE, RETURN, STOCK_ADJUST, PURCHASE, BACKUP
    entity_type = Column(String(50), default="")           # SALE_INVOICE, MEDICINE, BATCH, EXPENSE
    entity_id = Column(String(64), default="")
    details = Column(Text, default="")
    ip_address = Column(String(50), default="127.0.0.1")
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "username": self.username,
            "action": self.action,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "details": self.details,
            "ip_address": self.ip_address,
            "timestamp": self.timestamp.isoformat() if self.timestamp else None
        }
