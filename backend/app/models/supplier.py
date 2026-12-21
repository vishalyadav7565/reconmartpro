from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Date, DateTime, ForeignKey, Text
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), index=True, nullable=False)
    contact_person = Column(String(100), default="")
    phone = Column(String(30), default="")
    email = Column(String(100), default="")
    gstin = Column(String(50), default="")
    dl_number = Column(String(50), default="")  # Drug license number
    address = Column(String(255), default="")
    balance_due = Column(Float, default=0.0)    # Outstanding balance due to supplier
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    batches = relationship("MedicineBatch", back_populates="supplier")
    purchase_invoices = relationship("PurchaseInvoice", back_populates="supplier")
    payments = relationship("SupplierPayment", back_populates="supplier", cascade="all, delete-orphan")

    def to_dict(self):
        total_invoiced = sum(p.total_amount for p in self.purchase_invoices) if self.purchase_invoices else 0.0
        total_paid = sum(p.paid_amount for p in self.purchase_invoices) if self.purchase_invoices else 0.0
        balance = total_invoiced - total_paid

        return {
            "id": self.id,
            "name": self.name,
            "contact_person": self.contact_person,
            "phone": self.phone,
            "email": self.email,
            "gstin": self.gstin,
            "dl_number": self.dl_number,
            "address": self.address,
            "total_purchases": round(total_invoiced, 2),
            "total_paid": round(total_paid, 2),
            "balance_due": round(balance, 2),
        }

class PurchaseInvoice(Base):
    __tablename__ = "purchase_invoices"

    id = Column(Integer, primary_key=True, index=True)
    purchase_no = Column(String(50), unique=True, index=True, nullable=False) # e.g. PUR-202611-0001
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False)
    supplier_invoice_no = Column(String(50), default="")
    invoice_date = Column(Date, default=date.today)
    total_amount = Column(Float, nullable=False, default=0.0)
    tax_amount = Column(Float, nullable=False, default=0.0)
    discount_amount = Column(Float, default=0.0)
    paid_amount = Column(Float, default=0.0)
    payment_status = Column(String(20), default="PAID") # PAID, PARTIAL, DUE
    payment_mode = Column(String(30), default="BANK_TRANSFER") # CASH, UPI, BANK_TRANSFER, CHEQUE
    invoice_file_path = Column(String(500), default="") # Saved original PDF/image archive
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    supplier = relationship("Supplier", back_populates="purchase_invoices")
    items = relationship("PurchaseItem", back_populates="purchase", cascade="all, delete-orphan")
    payments = relationship("SupplierPayment", back_populates="purchase")

    def to_dict(self):
        return {
            "id": self.id,
            "purchase_no": self.purchase_no,
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier.name if self.supplier else None,
            "supplier_invoice_no": self.supplier_invoice_no,
            "invoice_date": self.invoice_date.isoformat() if self.invoice_date else None,
            "total_amount": self.total_amount,
            "tax_amount": self.tax_amount,
            "discount_amount": self.discount_amount,
            "paid_amount": self.paid_amount,
            "balance_due": round(self.total_amount - self.paid_amount, 2),
            "payment_status": self.payment_status,
            "payment_mode": self.payment_mode,
            "invoice_file_path": self.invoice_file_path,
            "notes": self.notes,
            "items": [it.to_dict() for it in self.items] if self.items else []
        }

class PurchaseItem(Base):
    __tablename__ = "purchase_items"

    id = Column(Integer, primary_key=True, index=True)
    purchase_id = Column(Integer, ForeignKey("purchase_invoices.id", ondelete="CASCADE"), nullable=False)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="RESTRICT"), nullable=False)
    batch_no = Column(String(64), nullable=False)
    mfg_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=False)
    quantity_strips = Column(Integer, nullable=False, default=0)
    free_strips = Column(Integer, default=0)
    cost_per_strip = Column(Float, nullable=False, default=0.0)
    mrp_per_strip = Column(Float, nullable=False, default=0.0)
    selling_price_per_strip = Column(Float, nullable=False, default=0.0)
    gst_rate = Column(Float, nullable=False, default=12.0)
    discount_percent = Column(Float, default=0.0)
    total_cost = Column(Float, nullable=False, default=0.0)

    # Relationships
    purchase = relationship("PurchaseInvoice", back_populates="items")
    medicine = relationship("Medicine")

    def to_dict(self):
        return {
            "id": self.id,
            "purchase_id": self.purchase_id,
            "medicine_id": self.medicine_id,
            "medicine_name": self.medicine.name if self.medicine else "",
            "batch_no": self.batch_no,
            "mfg_date": self.mfg_date.isoformat() if self.mfg_date else None,
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date else None,
            "quantity_strips": self.quantity_strips,
            "free_strips": self.free_strips,
            "cost_per_strip": self.cost_per_strip,
            "mrp_per_strip": self.mrp_per_strip,
            "selling_price_per_strip": self.selling_price_per_strip,
            "gst_rate": self.gst_rate,
            "discount_percent": self.discount_percent,
            "total_cost": self.total_cost
        }

class SupplierPayment(Base):
    __tablename__ = "supplier_payments"

    id = Column(Integer, primary_key=True, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False)
    purchase_id = Column(Integer, ForeignKey("purchase_invoices.id", ondelete="SET NULL"), nullable=True)
    amount = Column(Float, nullable=False)
    payment_mode = Column(String(30), default="BANK_TRANSFER") # CASH, UPI, BANK_TRANSFER, CHEQUE
    reference_no = Column(String(100), default="")
    payment_date = Column(Date, default=date.today)
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    supplier = relationship("Supplier", back_populates="payments")
    purchase = relationship("PurchaseInvoice", back_populates="payments")

    def to_dict(self):
        return {
            "id": self.id,
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier.name if self.supplier else "",
            "purchase_id": self.purchase_id,
            "purchase_no": self.purchase.purchase_no if self.purchase else None,
            "amount": self.amount,
            "payment_mode": self.payment_mode,
            "reference_no": self.reference_no,
            "payment_date": self.payment_date.isoformat() if self.payment_date else None,
            "notes": self.notes
        }
