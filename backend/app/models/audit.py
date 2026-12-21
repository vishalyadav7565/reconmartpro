from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, DateTime, ForeignKey
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class StockAuditLog(Base):
    __tablename__ = "stock_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("medicine_batches.id", ondelete="CASCADE"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False)
    previous_strips = Column(Integer, nullable=False, default=0)
    previous_loose = Column(Integer, nullable=False, default=0)
    audited_strips = Column(Integer, nullable=False, default=0)
    audited_loose = Column(Integer, nullable=False, default=0)
    difference_loose_units = Column(Integer, nullable=False, default=0)
    reason = Column(String(255), default="Physical Count Routine Audit")
    audited_by = Column(String(100), default="Pharmacist")
    device_source = Column(String(30), default="DESKTOP")  # DESKTOP, MOBILE_ANDROID
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    batch = relationship("MedicineBatch")
    medicine = relationship("Medicine")

    def to_dict(self):
        return {
            "id": self.id,
            "batch_id": self.batch_id,
            "medicine_id": self.medicine_id,
            "medicine_name": self.medicine.name if self.medicine else "",
            "batch_no": self.batch.batch_no if self.batch else "",
            "previous_strips": self.previous_strips,
            "previous_loose": self.previous_loose,
            "audited_strips": self.audited_strips,
            "audited_loose": self.audited_loose,
            "difference_loose_units": self.difference_loose_units,
            "reason": self.reason,
            "audited_by": self.audited_by,
            "device_source": self.device_source,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
