from typing import Optional, List, Literal
from datetime import date, datetime
from pydantic import BaseModel, Field

class BatchCreateSchema(BaseModel):
    batch_no: str
    mfg_date: Optional[date] = None
    expiry_date: date
    purchase_rate_per_strip: float = Field(..., ge=0)
    mrp_per_strip: float = Field(..., ge=0)
    sale_rate_per_strip: float = Field(..., ge=0)
    quantity_strips: int = Field(default=0, ge=0)
    quantity_loose_units: int = Field(default=0, ge=0)
    supplier_id: Optional[int] = None

class BatchUpdateStockSchema(BaseModel):
    quantity_strips: Optional[int] = None
    quantity_loose_units: Optional[int] = None
    reason: Optional[str] = "Manual stock adjustment"
    device_source: Optional[str] = "DESKTOP"

class MedicineCreateSchema(BaseModel):
    barcode: str
    name: str
    generic_name: Optional[str] = ""
    manufacturer: Optional[str] = ""
    category: Optional[str] = "General"
    dosage_form: Optional[str] = "Tablet"
    strength: Optional[str] = ""
    hsn_code: Optional[str] = "3004"
    schedule_type: Optional[str] = "GENERAL"  # GENERAL, SCHEDULE_H, SCHEDULE_H1, SCHEDULE_X, NARCOTIC
    units_per_strip: int = Field(default=10, ge=1)
    gst_rate: float = Field(default=12.0, ge=0)
    default_discount_type: Literal["PERCENT", "FIXED"] = "PERCENT"
    default_discount_value: float = Field(default=0.0, ge=0)
    min_stock_alert: int = Field(default=20, ge=0)
    rack_location: Optional[str] = ""
    initial_batch: Optional[BatchCreateSchema] = None

class MedicineUpdateSchema(BaseModel):
    barcode: Optional[str] = None
    name: Optional[str] = None
    generic_name: Optional[str] = None
    manufacturer: Optional[str] = None
    category: Optional[str] = None
    dosage_form: Optional[str] = None
    strength: Optional[str] = None
    hsn_code: Optional[str] = None
    schedule_type: Optional[str] = None
    units_per_strip: Optional[int] = None
    gst_rate: Optional[float] = None
    default_discount_type: Literal["PERCENT", "FIXED"] = "PERCENT"
    default_discount_value: float = Field(default=0.0, ge=0)
    min_stock_alert: Optional[int] = None
    rack_location: Optional[str] = None
    is_active: Optional[bool] = None
