from datetime import datetime, date
from sqlalchemy import (
    Column, Integer, String, Float, Date, DateTime, ForeignKey, Text
)
from backend.app.core.database import Base

class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String(50), nullable=False, index=True) # Rent, Electricity, Staff Salary, Maintenance, Packaging, Miscellaneous
    title = Column(String(150), nullable=False)
    amount = Column(Float, nullable=False, default=0.0)
    payment_mode = Column(String(30), default="CASH") # CASH, UPI, BANK_TRANSFER, CHEQUE
    expense_date = Column(Date, default=date.today, index=True)
    logged_by_user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    logged_by_name = Column(String(100), default="Pharmacist")
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "amount": self.amount,
            "payment_mode": self.payment_mode,
            "expense_date": self.expense_date.isoformat() if self.expense_date else None,
            "logged_by_name": self.logged_by_name,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
