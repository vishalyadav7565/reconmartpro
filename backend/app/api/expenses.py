from datetime import date, datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.app.core.database import get_db
from backend.app.models.expense import Expense

router = APIRouter(prefix="/expenses", tags=["Operating Expenses"])

class ExpenseCreate(BaseModel):
    category: str = Field(..., description="Rent, Electricity, Staff Salary, Maintenance, Packaging, Miscellaneous")
    title: str
    amount: float = Field(..., gt=0)
    payment_mode: str = Field(default="CASH")
    expense_date: Optional[date] = None
    notes: Optional[str] = ""

@router.post("", status_code=201)
def create_expense(data: ExpenseCreate, db: Session = Depends(get_db)):
    exp = Expense(
        category=data.category.strip(),
        title=data.title.strip(),
        amount=data.amount,
        payment_mode=data.payment_mode,
        expense_date=data.expense_date or date.today(),
        notes=data.notes or "",
        logged_by_name="Pharmacist"
    )
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return exp.to_dict()

@router.get("")
def list_expenses(
    category: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    query = db.query(Expense)
    if category:
        query = query.filter(Expense.category == category)
    if start_date:
        query = query.filter(Expense.expense_date >= start_date)
    if end_date:
        query = query.filter(Expense.expense_date <= end_date)

    expenses = query.order_by(Expense.expense_date.desc(), Expense.id.desc()).limit(limit).all()
    return [e.to_dict() for e in expenses]

@router.delete("/{expense_id}")
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    exp = db.query(Expense).filter(Expense.id == expense_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    db.delete(exp)
    db.commit()
    return {"status": "success", "message": "Expense deleted"}

@router.get("/summary")
def get_expense_summary(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Expense.category, func.sum(Expense.amount))
    if start_date:
        query = query.filter(Expense.expense_date >= start_date)
    if end_date:
        query = query.filter(Expense.expense_date <= end_date)

    rows = query.group_by(Expense.category).all()
    categories_breakdown = [{"category": cat, "total": round(amt, 2)} for cat, amt in rows]
    total_expense = sum(c["total"] for c in categories_breakdown)

    return {
        "total_expense": round(total_expense, 2),
        "by_category": categories_breakdown
    }
