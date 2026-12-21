from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, case, func, or_
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.models.sale import Doctor, SaleInvoice
from backend.app.schemas.doctor import DoctorCreate, DoctorUpdate

router = APIRouter(prefix="/doctors", tags=["Doctors"])


@router.post("", status_code=201)
def create_doctor(data: DoctorCreate, db: Session = Depends(get_db)):
    name = data.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Doctor name cannot be blank.")
    clinic_name = (data.clinic_name or "").strip()
    doctor = Doctor(
        name=name,
        phone=(data.phone or "").strip(),
        clinic_name=clinic_name,
        clinic_hospital=clinic_name,
        reg_no=(data.reg_no or "").strip(),
        is_active=True,
    )
    db.add(doctor)
    db.commit()
    db.refresh(doctor)
    return doctor.to_dict()


@router.get("")
def list_doctors(
    search: Optional[str] = None,
    include_inactive: bool = False,
    db: Session = Depends(get_db),
):
    query = db.query(Doctor)
    if not include_inactive:
        query = query.filter(Doctor.is_active.is_(True))
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(
            Doctor.name.ilike(term),
            Doctor.phone.ilike(term),
            Doctor.clinic_name.ilike(term),
            Doctor.reg_no.ilike(term),
        ))
    return [doctor.to_dict() for doctor in query.order_by(Doctor.name.asc()).all()]


@router.get("/report")
def doctor_activity_report(db: Session = Depends(get_db)):
    schedule_invoice_count = func.coalesce(
        func.sum(case((SaleInvoice.prescription_required.is_(True), 1), else_=0)),
        0,
    )
    rows = (
        db.query(Doctor, func.count(SaleInvoice.id), schedule_invoice_count)
        .outerjoin(
            SaleInvoice,
            and_(SaleInvoice.doctor_id == Doctor.id, SaleInvoice.status == "COMPLETED"),
        )
        .group_by(Doctor.id)
        .order_by(Doctor.name.asc())
        .all()
    )
    return [{
        **doctor.to_dict(),
        "invoice_count": int(invoice_count),
        "schedule_invoice_count": int(schedule_count),
    } for doctor, invoice_count, schedule_count in rows]


@router.get("/{doctor_id}")
def get_doctor(doctor_id: int, db: Session = Depends(get_db)):
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    return doctor.to_dict()


@router.put("/{doctor_id}")
def update_doctor(doctor_id: int, data: DoctorUpdate, db: Session = Depends(get_db)):
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    fields = data.model_dump(exclude_unset=True)
    if "name" in fields:
        if fields["name"] is None:
            raise HTTPException(status_code=422, detail="Doctor name cannot be null.")
        fields["name"] = fields["name"].strip()
        if not fields["name"]:
            raise HTTPException(status_code=422, detail="Doctor name cannot be blank.")
    if "phone" in fields:
        fields["phone"] = (fields["phone"] or "").strip()
    if "reg_no" in fields:
        fields["reg_no"] = (fields["reg_no"] or "").strip()
    if "clinic_name" in fields:
        clinic_name = (fields["clinic_name"] or "").strip()
        doctor.clinic_name = clinic_name
        doctor.clinic_hospital = clinic_name
        fields.pop("clinic_name")
    if "is_active" in fields and fields["is_active"] is None:
        fields.pop("is_active")
    for field, value in fields.items():
        setattr(doctor, field, value)
    db.commit()
    db.refresh(doctor)
    return doctor.to_dict()


@router.delete("/{doctor_id}")
def deactivate_doctor(doctor_id: int, db: Session = Depends(get_db)):
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found.")
    doctor.is_active = False
    db.commit()
    db.refresh(doctor)
    return doctor.to_dict()
