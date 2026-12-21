from datetime import datetime, date
import json
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, Date, DateTime, Text,
    ForeignKey, Index
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), index=True, nullable=False)
    phone = Column(String(30), index=True, default="")
    email = Column(String(100), default="")
    address = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "address": self.address,
        }

class Doctor(Base):
    __tablename__ = "doctors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), index=True, nullable=False)
    reg_no = Column(String(60), index=True, default="")  # Medical Council Registration #
    clinic_hospital = Column(String(200), default="")
    clinic_name = Column(String(200), default="")
    phone = Column(String(30), default="")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "reg_no": self.reg_no,
            "clinic_name": self.clinic_name or self.clinic_hospital or "",
            "clinic_hospital": self.clinic_hospital or self.clinic_name or "",
            "phone": self.phone,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

class SaleInvoice(Base):
    __tablename__ = "sales_invoices"

    id = Column(Integer, primary_key=True, index=True)
    invoice_no = Column(String(50), unique=True, index=True, nullable=False)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True)
    customer_name = Column(String(150), default="Cash Customer")
    customer_phone = Column(String(30), default="")
    doctor_id = Column(Integer, ForeignKey("doctors.id", ondelete="SET NULL"), nullable=True)
    doctor_name = Column(String(150), default="")
    doctor_reg_no = Column(String(60), default="")
    prescription_required = Column(Boolean, default=False)
    subtotal = Column(Float, nullable=False, default=0.0)
    discount_amount = Column(Float, default=0.0)
    net_sales_before_tax = Column(Float, default=0.0, nullable=False)
    tax_amount = Column(Float, default=0.0)
    cgst_amount = Column(Float, default=0.0)
    sgst_amount = Column(Float, default=0.0)
    grand_total = Column(Float, nullable=False, default=0.0)
    total_cogs = Column(Float, nullable=False, default=0.0) # Actual cost of goods sold based on batch cost
    total_profit = Column(Float, nullable=False, default=0.0)
    pricing_warnings_json = Column(Text, default="[]", nullable=False)
    payment_mode = Column(String(20), default="CASH")  # CASH, UPI, CARD, CREDIT
    status = Column(String(20), default="COMPLETED")    # COMPLETED, CANCELLED, REFUNDED
    source = Column(String(30), default="DESKTOP")      # DESKTOP, MOBILE_ANDROID
    client_tx_id = Column(String(64), unique=True, index=True, nullable=True)  # Idempotent mobile UUID
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    customer = relationship("Customer")
    doctor = relationship("Doctor")
    items = relationship("SaleItem", back_populates="invoice", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "invoice_no": self.invoice_no,
            "customer_name": self.customer_name,
            "customer_phone": self.customer_phone,
            "doctor_id": self.doctor_id,
            "doctor_name": self.doctor_name,
            "doctor_reg_no": self.doctor_reg_no,
            "prescription_required": self.prescription_required,
            "subtotal": self.subtotal,
            "discount_amount": self.discount_amount,
            "net_sales_before_tax": self.net_sales_before_tax,
            "tax_amount": self.tax_amount,
            "cgst_amount": self.cgst_amount,
            "sgst_amount": self.sgst_amount,
            "grand_total": self.grand_total,
            "total_cogs": self.total_cogs,
            "total_profit": self.total_profit,
            "pricing_warnings": json.loads(self.pricing_warnings_json or "[]"),
            "payment_mode": self.payment_mode,
            "status": self.status,
            "source": self.source,
            "client_tx_id": self.client_tx_id,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "items": [it.to_dict() for it in self.items] if self.items else []
        }

class SaleItem(Base):
    __tablename__ = "sales_invoice_items"

    id = Column(Integer, primary_key=True, index=True)
    invoice_id = Column(Integer, ForeignKey("sales_invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    batch_id = Column(Integer, ForeignKey("medicine_batches.id", ondelete="RESTRICT"), nullable=False)
    medicine_name = Column(String(255), nullable=False)
    schedule_type = Column(String(20), default="GENERAL")
    batch_no = Column(String(64), nullable=False)
    expiry_date = Column(Date, nullable=False)
    unit_type = Column(String(10), nullable=False)  # STRIP or LOOSE
    quantity = Column(Integer, nullable=False)
    units_per_strip = Column(Integer, nullable=False, default=10)
    equivalent_loose_units = Column(Integer, nullable=False)
    unit_price = Column(Float, nullable=False)      # Price charged per unit sold (strip or loose)
    cost_price_per_unit = Column(Float, nullable=False) # Snapshot for accurate profit ledger
    gst_rate = Column(Float, nullable=False, default=12.0)
    gst_amount = Column(Float, nullable=False, default=0.0)
    discount_type = Column(String(10), default="PERCENT", nullable=False)
    discount_value = Column(Float, default=0.0, nullable=False)
    discount_amount = Column(Float, default=0.0, nullable=False)
    discount_percent = Column(Float, default=0.0)
    total_price = Column(Float, nullable=False)
    profit = Column(Float, nullable=False, default=0.0)

    # Relationships
    invoice = relationship("SaleInvoice", back_populates="items")
    medicine = relationship("Medicine")
    batch = relationship("MedicineBatch")

    def to_dict(self):
        return {
            "id": self.id,
            "invoice_id": self.invoice_id,
            "medicine_id": self.medicine_id,
            "batch_id": self.batch_id,
            "medicine_name": self.medicine_name,
            "schedule_type": self.schedule_type,
            "batch_no": self.batch_no,
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date else None,
            "unit_type": self.unit_type,
            "quantity": self.quantity,
            "units_per_strip": self.units_per_strip,
            "equivalent_loose_units": self.equivalent_loose_units,
            "unit_price": self.unit_price,
            "cost_price_per_unit": self.cost_price_per_unit,
            "gst_rate": self.gst_rate,
            "gst_amount": self.gst_amount,
            "discount_type": self.discount_type,
            "discount_value": self.discount_value,
            "discount_amount": self.discount_amount,
            "discount_percent": self.discount_percent,
            "total_price": self.total_price,
            "profit": self.profit
        }
