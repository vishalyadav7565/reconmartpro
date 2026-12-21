from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field
from backend.app.schemas.sale import CheckoutInvoiceSchema, StockAuditSchema

class DeviceRegisterSchema(BaseModel):
    device_id: str
    device_name: str

class SyncPullRequest(BaseModel):
    device_id: str
    since_revision: int = Field(default=0, ge=0)

class SyncPushRequest(BaseModel):
    device_id: str
    offline_sales: List[CheckoutInvoiceSchema] = []
    stock_audits: List[StockAuditSchema] = []

class SyncResponse(BaseModel):
    status: str
    current_server_revision: int
    pushed_sales_count: int
    pushed_audits_count: int
    errors: List[str] = []
