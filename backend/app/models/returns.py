from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Date, DateTime, ForeignKey, Text
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class SalesReturn(Base):
    __tablename__ = "sales_returns"

    id = Column(Integer, primary_key=True, index=True)
    return_no = Column(String(50), unique=True, index=True, nullable=False)
    invoice_id = Column(Integer, ForeignKey("sales_invoices.id", ondelete="RESTRICT"), nullable=False)
    invoice_no = Column(String(50), nullable=False)
    customer_name = Column(String(150), default="")
    return_date = Column(DateTime, default=datetime.utcnow, index=True)
    total_refund_amount = Column(Float, nullable=False, default=0.0)
    reason = Column(String(255), default="Customer return")
    handled_by = Column(String(100), default="Pharmacist")

    # Relationships
    invoice = relationship("SaleInvoice")
    items = relationship("SalesReturnItem", back_populates="sales_return", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "return_no": self.return_no,
            "invoice_id": self.invoice_id,
            "invoice_no": self.invoice_no,
            "customer_name": self.customer_name,
            "return_date": self.return_date.isoformat() if self.return_date else None,
            "total_refund_amount": self.total_refund_amount,
            "reason": self.reason,
            "handled_by": self.handled_by,
            "items": [it.to_dict() for it in self.items] if self.items else []
        }

class SalesReturnItem(Base):
    __tablename__ = "sales_return_items"

    id = Column(Integer, primary_key=True, index=True)
    return_id = Column(Integer, ForeignKey("sales_returns.id", ondelete="CASCADE"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    batch_id = Column(Integer, ForeignKey("medicine_batches.id", ondelete="RESTRICT"), nullable=False)
    medicine_name = Column(String(255), nullable=False)
    batch_no = Column(String(64), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_type = Column(String(10), nullable=False) # STRIP or LOOSE
    unit_refund_price = Column(Float, nullable=False)
    total_refund = Column(Float, nullable=False)

    # Relationships
    sales_return = relationship("SalesReturn", back_populates="items")
    medicine = relationship("Medicine")
    batch = relationship("MedicineBatch")

    def to_dict(self):
        return {
            "id": self.id,
            "medicine_id": self.medicine_id,
            "batch_id": self.batch_id,
            "medicine_name": self.medicine_name,
            "batch_no": self.batch_no,
            "quantity": self.quantity,
            "unit_type": self.unit_type,
            "unit_refund_price": self.unit_refund_price,
            "total_refund": self.total_refund
        }

class PurchaseReturn(Base):
    __tablename__ = "purchase_returns"

    id = Column(Integer, primary_key=True, index=True)
    return_no = Column(String(50), unique=True, index=True, nullable=False)
    purchase_id = Column(Integer, ForeignKey("purchase_invoices.id", ondelete="SET NULL"), nullable=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False)
    supplier_name = Column(String(200), default="")
    return_date = Column(DateTime, default=datetime.utcnow, index=True)
    total_refund_amount = Column(Float, nullable=False, default=0.0)
    reason = Column(String(255), default="Near Expiry / Defective batch return to supplier")
    handled_by = Column(String(100), default="Store Manager")

    # Relationships
    supplier = relationship("Supplier")
    items = relationship("PurchaseReturnItem", back_populates="purchase_return", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "return_no": self.return_no,
            "purchase_id": self.purchase_id,
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier_name,
            "return_date": self.return_date.isoformat() if self.return_date else None,
            "total_refund_amount": self.total_refund_amount,
            "reason": self.reason,
            "handled_by": self.handled_by,
            "items": [it.to_dict() for it in self.items] if self.items else []
        }

class PurchaseReturnItem(Base):
    __tablename__ = "purchase_return_items"

    id = Column(Integer, primary_key=True, index=True)
    return_id = Column(Integer, ForeignKey("purchase_returns.id", ondelete="CASCADE"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    batch_id = Column(Integer, ForeignKey("medicine_batches.id", ondelete="RESTRICT"), nullable=False)
    medicine_name = Column(String(255), nullable=False)
    batch_no = Column(String(64), nullable=False)
    quantity_strips = Column(Integer, nullable=False)
    unit_cost = Column(Float, nullable=False)
    total_refund = Column(Float, nullable=False)

    # Relationships
    purchase_return = relationship("PurchaseReturn", back_populates="items")
    medicine = relationship("Medicine")
    batch = relationship("MedicineBatch")

    def to_dict(self):
        return {
            "id": self.id,
            "medicine_id": self.medicine_id,
            "batch_id": self.batch_id,
            "medicine_name": self.medicine_name,
            "batch_no": self.batch_no,
            "quantity_strips": self.quantity_strips,
            "unit_cost": self.unit_cost,
            "total_refund": self.total_refund
        }
