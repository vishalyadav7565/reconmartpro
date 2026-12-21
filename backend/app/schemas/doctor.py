from typing import Optional

from pydantic import BaseModel, Field


class DoctorCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    phone: Optional[str] = Field(default="", max_length=30)
    clinic_name: Optional[str] = Field(default="", max_length=200)
    reg_no: Optional[str] = Field(default="", max_length=60)


class DoctorUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    phone: Optional[str] = Field(default=None, max_length=30)
    clinic_name: Optional[str] = Field(default=None, max_length=200)
    reg_no: Optional[str] = Field(default=None, max_length=60)
    is_active: Optional[bool] = None
