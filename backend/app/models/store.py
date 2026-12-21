from datetime import datetime
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text
from backend.app.core.database import Base


class StoreProfile(Base):
    __tablename__ = "store_profiles"

    id = Column(Integer, primary_key=True, index=True)
    store_name = Column(String(200), nullable=False, default="PharmaCare Pro")
    tagline = Column(String(200), default="Licensed Pharmacy & Retail Drug Store")
    owner_name = Column(String(150), default="")
    phone = Column(String(30), default="")
    email = Column(String(120), default="")
    gstin = Column(String(50), default="")
    dl_number = Column(String(80), default="")
    address = Column(Text, default="")
    is_registered = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "store_name": self.store_name,
            "tagline": self.tagline or "Licensed Pharmacy & Retail Drug Store",
            "owner_name": self.owner_name or "",
            "phone": self.phone or "",
            "email": self.email or "",
            "gstin": self.gstin or "",
            "dl_number": self.dl_number or "",
            "address": self.address or "",
            "is_registered": bool(self.is_registered),
        }
