from typing import Optional, List, Literal
from pydantic import BaseModel, Field

class CartItemSchema(BaseModel):
    medicine_id: int
    batch_id: Optional[int] = None   # If None, system applies FEFO (First-Expiry-First-Out)
    unit_type: str = Field(default="STRIP") # STRIP or LOOSE
    quantity: int = Field(..., gt=0)
    discount_percent: float = Field(default=0.0, ge=0.0, le=100.0)
    discount_type: Literal["PERCENT", "FIXED"] = "PERCENT"
    discount_value: float = Field(default=0.0, ge=0.0)

class CheckoutInvoiceSchema(BaseModel):
    customer_name: Optional[str] = "Walk-in Customer"
    customer_phone: Optional[str] = ""
    doctor_id: Optional[int] = Field(default=None, gt=0)
    doctor_name: Optional[str] = ""
    doctor_reg_no: Optional[str] = ""
    payment_mode: str = Field(default="CASH")  # CASH, UPI, CARD, CREDIT
    discount_amount: float = Field(default=0.0, ge=0.0)
    discount_type: Literal["PERCENT", "FIXED"] = "FIXED"
    discount_value: float = Field(default=0.0, ge=0.0)
    source: str = Field(default="DESKTOP")     # DESKTOP or MOBILE_ANDROID
    client_tx_id: Optional[str] = None         # Client-generated UUID for idempotent offline sync
    items: List[CartItemSchema]

class StockAuditSchema(BaseModel):
    batch_id: int
    audited_strips: int = Field(..., ge=0)
    audited_loose: int = Field(..., ge=0)
    reason: Optional[str] = "Physical Count Verification"
    audited_by: Optional[str] = "Pharmacist"
    device_source: Optional[str] = "DESKTOP"
