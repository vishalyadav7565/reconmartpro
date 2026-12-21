from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, Date, DateTime,
    ForeignKey, UniqueConstraint, Index
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class Medicine(Base):
    __tablename__ = "medicines"

    id = Column(Integer, primary_key=True, index=True)
    barcode = Column(String(64), unique=True, index=True, nullable=False)
    name = Column(String(255), index=True, nullable=False)
    generic_name = Column(String(255), index=True, default="")  # Salt Composition
    brand = Column(String(150), default="")                     # Brand name
    manufacturer = Column(String(150), default="")              # Manufacturer / Pharma Company
    category = Column(String(100), default="General")           # Antibiotic, Analgesic, etc.
    dosage_form = Column(String(50), default="Tablet")          # Tablet, Capsule, Syrup, Injection, Ointment
    strength = Column(String(50), default="")                   # 500mg, 10mg, 100ml
    hsn_code = Column(String(20), default="3004")
    schedule_type = Column(String(20), default="GENERAL")       # GENERAL, SCHEDULE_H, SCHEDULE_H1, SCHEDULE_X, NARCOTIC
    unit = Column(String(30), default="Strips")                 # Strips, Bottles, Tubes, Vials, Boxes
    units_per_strip = Column(Integer, default=10, nullable=False)
    gst_rate = Column(Float, default=12.0)                     # GST rate % (0%, 5%, 12%, 18%)
    default_discount_type = Column(String(10), default="PERCENT", nullable=False)
    default_discount_value = Column(Float, default=0.0, nullable=False)
    min_stock_alert = Column(Integer, default=20)              # In total loose units
    rack_location = Column(String(50), default="")              # Rack number / Shelf location (e.g. Shelf B-2)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    batches = relationship("MedicineBatch", back_populates="medicine", cascade="all, delete-orphan", order_by="MedicineBatch.expiry_date")

    def to_dict(self):
        total_loose = sum(b.total_units for b in self.batches) if self.batches else 0
        total_strips = total_loose // self.units_per_strip if self.units_per_strip > 0 else 0
        remaining_loose = total_loose % self.units_per_strip if self.units_per_strip > 0 else 0
        return {
            "id": self.id,
            "barcode": self.barcode,
            "name": self.name,
            "generic_name": self.generic_name,
            "brand": self.brand or self.name,
            "manufacturer": self.manufacturer,
            "category": self.category,
            "dosage_form": self.dosage_form,
            "strength": self.strength,
            "hsn_code": self.hsn_code,
            "schedule_type": self.schedule_type,
            "unit": self.unit,
            "units_per_strip": self.units_per_strip,
            "gst_rate": self.gst_rate,
            "default_discount_type": self.default_discount_type,
            "default_discount_value": self.default_discount_value,
            "min_stock_alert": self.min_stock_alert,
            "rack_location": self.rack_location,
            "is_active": self.is_active,
            "total_strips": total_strips,
            "remaining_loose": remaining_loose,
            "total_loose_units": total_loose,
            "batch_count": len(self.batches) if self.batches else 0,
            "batches": [b.to_dict() for b in self.batches] if self.batches else []
        }

class MedicineBatch(Base):
    __tablename__ = "medicine_batches"

    id = Column(Integer, primary_key=True, index=True)
    medicine_id = Column(Integer, ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_no = Column(String(64), nullable=False)
    mfg_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=False, index=True)
    purchase_rate_per_strip = Column(Float, nullable=False, default=0.0) # Purchase price per strip
    mrp_per_strip = Column(Float, nullable=False, default=0.0)           # MRP printed on strip
    sale_rate_per_strip = Column(Float, nullable=False, default=0.0)      # Actual selling price per strip
    quantity_strips = Column(Integer, default=0, nullable=False)         # Available quantity in strips
    quantity_loose_units = Column(Integer, default=0, nullable=False)    # Available loose quantity
    barcode = Column(String(64), default="")                             # Batch specific barcode
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    medicine = relationship("Medicine", back_populates="batches")
    supplier = relationship("Supplier", back_populates="batches")

    __table_args__ = (
        UniqueConstraint("medicine_id", "batch_no", name="uix_medicine_batch"),
        Index("idx_batch_expiry", "expiry_date"),
    )

    @property
    def total_units(self) -> int:
        units_per_strip = self.medicine.units_per_strip if self.medicine else 10
        return (self.quantity_strips * units_per_strip) + self.quantity_loose_units

    @property
    def is_expired(self) -> bool:
        return self.expiry_date < date.today()

    @property
    def days_to_expiry(self) -> int:
        return (self.expiry_date - date.today()).days

    def to_dict(self):
        units_per_strip = self.medicine.units_per_strip if self.medicine else 10
        total_loose = (self.quantity_strips * units_per_strip) + self.quantity_loose_units
        sale_per_unit = round(self.sale_rate_per_strip / units_per_strip, 2) if units_per_strip > 0 else 0.0
        cost_per_unit = round(self.purchase_rate_per_strip / units_per_strip, 2) if units_per_strip > 0 else 0.0
        mrp_per_unit = round(self.mrp_per_strip / units_per_strip, 2) if units_per_strip > 0 else 0.0

        return {
            "id": self.id,
            "medicine_id": self.medicine_id,
            "medicine_name": self.medicine.name if self.medicine else "",
            "medicine_barcode": self.medicine.barcode if self.medicine else "",
            "schedule_type": self.medicine.schedule_type if self.medicine else "GENERAL",
            "unit": self.medicine.unit if self.medicine else "Strips",
            "units_per_strip": units_per_strip,
            "batch_no": self.batch_no,
            "mfg_date": self.mfg_date.isoformat() if self.mfg_date else None,
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date else None,
            "purchase_rate_per_strip": self.purchase_rate_per_strip,
            "mrp_per_strip": self.mrp_per_strip,
            "sale_rate_per_strip": self.sale_rate_per_strip,
            "cost_per_unit": cost_per_unit,
            "mrp_per_unit": mrp_per_unit,
            "sale_per_unit": sale_per_unit,
            "quantity_strips": self.quantity_strips,
            "quantity_loose_units": self.quantity_loose_units,
            "total_loose_units": total_loose,
            "barcode": self.barcode or (self.medicine.barcode if self.medicine else ""),
            "supplier_id": self.supplier_id,
            "supplier_name": self.supplier.name if self.supplier else None,
            "is_expired": self.is_expired,
            "days_to_expiry": self.days_to_expiry,
        }
