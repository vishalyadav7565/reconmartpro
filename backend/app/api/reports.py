import csv
import io
from datetime import datetime, date, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.app.core.database import get_db
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import SaleInvoice, SaleItem
from backend.app.models.supplier import PurchaseInvoice
from backend.app.models.expense import Expense
from backend.app.models.store import StoreProfile

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


def _invoice_discount_ratio(invoice: SaleInvoice) -> float:
    subtotal = max(float(invoice.subtotal or 0.0), 0.0)
    if subtotal == 0:
        return 0.0
    discount = min(max(float(invoice.discount_amount or 0.0), 0.0), subtotal)
    return (subtotal - discount) / subtotal


def _invoice_net_sales_before_tax(invoice: SaleInvoice) -> float:
    if invoice.net_sales_before_tax:
        return float(invoice.net_sales_before_tax)
    if not invoice.items:
        return 0.0
    line_net_sales = sum(max(0.0, item.total_price - item.gst_amount) for item in invoice.items)
    return round(line_net_sales * _invoice_discount_ratio(invoice), 2)


def _invoice_true_profit(invoice: SaleInvoice) -> float:
    cogs = sum(item.cost_price_per_unit * item.quantity for item in invoice.items)
    return round(_invoice_net_sales_before_tax(invoice) - cogs, 2)


@router.get("/dashboard")
def dashboard_metrics(db: Session = Depends(get_db)):
    """
    Live real-time dashboard statistics calculated directly from master SQLite database.
    Zero fake statistics.
    """
    today_start = datetime.combine(date.today(), datetime.min.time())
    month_start = datetime.combine(date.today().replace(day=1), datetime.min.time())

    # Today's Sales & COGS
    today_invoices = db.query(SaleInvoice).filter(SaleInvoice.created_at >= today_start, SaleInvoice.status != "CANCELLED").all()
    today_sales = sum(inv.grand_total for inv in today_invoices)
    today_discounts = sum(inv.discount_amount or 0.0 for inv in today_invoices)

    today_items = (
        db.query(SaleItem)
        .join(SaleInvoice, SaleItem.invoice_id == SaleInvoice.id)
        .filter(SaleInvoice.created_at >= today_start, SaleInvoice.status != "CANCELLED")
        .all()
    )
    today_cogs = sum(it.cost_price_per_unit * it.quantity for it in today_items)
    today_discounts += sum(it.discount_amount or 0.0 for it in today_items)
    today_gross_profit = sum(_invoice_true_profit(inv) for inv in today_invoices)
    today_net_sales_before_tax = sum(_invoice_net_sales_before_tax(inv) for inv in today_invoices)

    # Today's Expenses
    today_expenses_total = (
        db.query(func.coalesce(func.sum(Expense.amount), 0.0))
        .filter(Expense.expense_date == date.today())
        .scalar()
    )
    today_net_profit = today_gross_profit - today_expenses_total

    # Today's Purchases
    today_purchases = (
        db.query(func.coalesce(func.sum(PurchaseInvoice.total_amount), 0.0))
        .filter(PurchaseInvoice.invoice_date == date.today())
        .scalar()
    )

    # Total Medicines & Batches
    total_medicines = db.query(Medicine).filter(Medicine.is_active == True).count()

    # Total Stock Value at Cost and at MRP
    all_batches = db.query(MedicineBatch).all()
    stock_value_cost = 0.0
    stock_value_mrp = 0.0
    for b in all_batches:
        pack = b.medicine.units_per_strip if b.medicine and b.medicine.units_per_strip > 0 else 10
        stock_value_cost += (b.quantity_strips * b.purchase_rate_per_strip) + (b.quantity_loose_units * (b.purchase_rate_per_strip / pack))
        stock_value_mrp += (b.quantity_strips * b.mrp_per_strip) + (b.quantity_loose_units * (b.mrp_per_strip / pack))

    # Expiry counts
    today_dt = date.today()
    exp_90 = today_dt + timedelta(days=90)
    exp_30 = today_dt + timedelta(days=30)

    expired_count = db.query(MedicineBatch).filter(
        MedicineBatch.expiry_date < today_dt,
        (MedicineBatch.quantity_strips > 0) | (MedicineBatch.quantity_loose_units > 0)
    ).count()

    near_expiry_count = db.query(MedicineBatch).filter(
        MedicineBatch.expiry_date >= today_dt,
        MedicineBatch.expiry_date <= exp_90,
        (MedicineBatch.quantity_strips > 0) | (MedicineBatch.quantity_loose_units > 0)
    ).count()

    # Low stock & before-empty medicines list
    all_meds = db.query(Medicine).filter(Medicine.is_active == True).all()
    low_stock_items = []
    out_of_stock_count = 0
    for m in all_meds:
        m_dict = m.to_dict()
        total_loose = m_dict["total_loose_units"]
        threshold = m.min_stock_alert or 0
        if total_loose <= threshold:
            if total_loose <= 0:
                status = "OUT_OF_STOCK"
                out_of_stock_count += 1
            elif total_loose <= max(1, threshold // 2):
                status = "CRITICAL_LOW"
            else:
                status = "LOW_STOCK"
            low_stock_items.append({
                "id": m_dict["id"],
                "name": m_dict["name"],
                "generic_name": m_dict["generic_name"],
                "brand": m_dict["brand"],
                "unit": m_dict["unit"],
                "units_per_strip": m_dict["units_per_strip"],
                "total_strips": m_dict["total_strips"],
                "remaining_loose": m_dict["remaining_loose"],
                "total_loose_units": total_loose,
                "min_stock_alert": threshold,
                "rack_location": m_dict["rack_location"],
                "stock_status": status,
            })
    low_stock_items.sort(key=lambda item: (item["total_loose_units"] > 0, item["total_loose_units"]))
    low_stock_count = len(low_stock_items)

    # Recent Invoices
    recent_invoices = db.query(SaleInvoice).order_by(SaleInvoice.id.desc()).limit(8).all()

    # Last 7 Days Daily Sales Chart Data
    chart_days = []
    for i in range(6, -1, -1):
        d = today_dt - timedelta(days=i)
        d_start = datetime.combine(d, datetime.min.time())
        d_end = datetime.combine(d, datetime.max.time())
        d_sales = db.query(func.coalesce(func.sum(SaleInvoice.grand_total), 0.0)).filter(
            SaleInvoice.created_at >= d_start,
            SaleInvoice.created_at <= d_end,
            SaleInvoice.status != "CANCELLED"
        ).scalar()
        day_invoices = db.query(SaleInvoice).filter(
            SaleInvoice.created_at >= d_start,
            SaleInvoice.created_at <= d_end,
            SaleInvoice.status != "CANCELLED"
        ).all()
        d_profit = sum(_invoice_true_profit(invoice) for invoice in day_invoices)
        chart_days.append({
            "date": d.strftime("%a %d"),
            "sales": round(d_sales, 2),
            "profit": round(d_profit, 2)
        })

    return {
        "today": {
            "invoice_count": len(today_invoices),
            "total_sales": round(today_sales, 2),
            "net_sales_before_tax": round(today_net_sales_before_tax, 2),
            "today_purchases": round(today_purchases, 2),
            "total_cogs": round(today_cogs, 2),
            "total_discounts": round(today_discounts, 2),
            "total_profit": round(today_gross_profit, 2),
            "gross_profit": round(today_gross_profit, 2),
            "expenses": round(today_expenses_total, 2),
            "net_profit": round(today_net_profit, 2),
        },
        "inventory": {
            "total_medicines": total_medicines,
            "stock_value_cost": round(stock_value_cost, 2),
            "stock_value_mrp": round(stock_value_mrp, 2),
            "low_stock_count": low_stock_count,
            "out_of_stock_count": out_of_stock_count,
            "near_expiry_count": near_expiry_count,
            "expired_count": expired_count,
        },
        "low_stock_items": low_stock_items[:25],
        "chart_data": chart_days,
        "recent_invoices": [
            {
                **inv.to_dict(),
                "net_sales_before_tax": _invoice_net_sales_before_tax(inv),
                "total_profit": _invoice_true_profit(inv),
            }
            for inv in recent_invoices
        ]
    }

@router.get("/pnl")
def get_profit_and_loss(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    period: str = "monthly", # daily, weekly, monthly
    db: Session = Depends(get_db)
):
    """
    Module H: Detailed Profit & Loss calculation.
    Uses actual cost of goods sold (COGS) recorded at batch time.
    """
    if not start_date:
        start_date = date.today().replace(day=1)
    if not end_date:
        end_date = date.today()

    start_dt = datetime.combine(start_date, datetime.min.time())
    end_dt = datetime.combine(end_date, datetime.max.time())

    # 1. Total Sales & Discounts
    invoices = db.query(SaleInvoice).filter(
        SaleInvoice.created_at >= start_dt,
        SaleInvoice.created_at <= end_dt,
        SaleInvoice.status != "CANCELLED"
    ).all()

    total_sales = sum(inv.grand_total for inv in invoices)
    total_discounts = sum(inv.discount_amount or 0.0 for inv in invoices)
    invoice_by_id = {inv.id: inv for inv in invoices}

    # 2. Cost of Goods Sold (Actual Batch Purchase Cost)
    items = (
        db.query(SaleItem)
        .join(SaleInvoice, SaleItem.invoice_id == SaleInvoice.id)
        .filter(
            SaleInvoice.created_at >= start_dt,
            SaleInvoice.created_at <= end_dt,
            SaleInvoice.status != "CANCELLED"
        )
        .all()
    )

    total_cogs = sum(it.cost_price_per_unit * it.quantity for it in items)
    net_sales_before_tax = sum(_invoice_net_sales_before_tax(inv) for inv in invoices)
    gross_profit = round(net_sales_before_tax - total_cogs, 2)
    total_discounts += sum(it.discount_amount or 0.0 for it in items)

    # 3. Operating Expenses
    expenses = db.query(Expense).filter(
        Expense.expense_date >= start_date,
        Expense.expense_date <= end_date
    ).all()
    total_expenses = sum(e.amount for e in expenses)

    net_profit = gross_profit - total_expenses
    gross_margin_pct = (gross_profit / net_sales_before_tax * 100) if net_sales_before_tax > 0 else 0.0
    net_margin_pct = (net_profit / net_sales_before_tax * 100) if net_sales_before_tax > 0 else 0.0

    # 4. Profit by Medicine
    med_profit_map = {}
    for it in items:
        if it.medicine_name not in med_profit_map:
            med_profit_map[it.medicine_name] = {
                "medicine_name": it.medicine_name,
                "quantity_sold": 0,
                "revenue": 0.0,
                "cogs": 0.0,
                "profit": 0.0
            }
        rec = med_profit_map[it.medicine_name]
        rec["quantity_sold"] += it.quantity
        invoice = invoice_by_id.get(it.invoice_id)
        discount_ratio = _invoice_discount_ratio(invoice) if invoice else 1.0
        net_revenue = max(0.0, it.total_price - it.gst_amount) * discount_ratio
        rec["revenue"] += net_revenue
        cogs = it.cost_price_per_unit * it.quantity
        rec["cogs"] += cogs
        rec["profit"] += (net_revenue - cogs)

    profit_by_medicine = sorted(
        [
            {
                "medicine_name": k,
                "quantity_sold": v["quantity_sold"],
                "revenue": round(v["revenue"], 2),
                "cogs": round(v["cogs"], 2),
                "profit": round(v["profit"], 2),
                "margin_pct": round((v["profit"] / v["revenue"] * 100), 1) if v["revenue"] > 0 else 0.0
            }
            for k, v in med_profit_map.items()
        ],
        key=lambda x: x["profit"],
        reverse=True
    )

    # 5. Profit by Batch
    batch_profit_map = {}
    for it in items:
        key = f"{it.medicine_name} ({it.batch_no})"
        if key not in batch_profit_map:
            batch_profit_map[key] = {
                "medicine_name": it.medicine_name,
                "batch_no": it.batch_no,
                "quantity_sold": 0,
                "revenue": 0.0,
                "cogs": 0.0,
                "profit": 0.0
            }
        rec = batch_profit_map[key]
        rec["quantity_sold"] += it.quantity
        invoice = invoice_by_id.get(it.invoice_id)
        discount_ratio = _invoice_discount_ratio(invoice) if invoice else 1.0
        net_revenue = max(0.0, it.total_price - it.gst_amount) * discount_ratio
        rec["revenue"] += net_revenue
        cogs = it.cost_price_per_unit * it.quantity
        rec["cogs"] += cogs
        rec["profit"] += (net_revenue - cogs)

    profit_by_batch = sorted(
        [
            {
                "medicine_batch": k,
                "medicine_name": v["medicine_name"],
                "batch_no": v["batch_no"],
                "quantity_sold": v["quantity_sold"],
                "revenue": round(v["revenue"], 2),
                "cogs": round(v["cogs"], 2),
                "profit": round(v["profit"], 2),
            }
            for k, v in batch_profit_map.items()
        ],
        key=lambda x: x["profit"],
        reverse=True
    )

    return {
        "summary": {
            "period": f"{start_date} to {end_date}",
            "total_sales": round(total_sales, 2),
            "net_sales_before_tax": round(net_sales_before_tax, 2),
            "total_cogs": round(total_cogs, 2),
            "gross_profit": round(gross_profit, 2),
            "gross_margin_pct": round(gross_margin_pct, 1),
            "discounts": round(total_discounts, 2),
            "total_discounts": round(total_discounts, 2),
            "operating_expenses": round(total_expenses, 2),
            "net_profit": round(net_profit, 2),
            "net_margin_pct": round(net_margin_pct, 1),
        },
        "profit_by_medicine": profit_by_medicine[:25],
        "profit_by_batch": profit_by_batch[:25],
        "expense_breakdown": [e.to_dict() for e in expenses[:20]]
    }

@router.get("/pnl/export-csv")
def export_pnl_csv(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db)
):
    """Export Profit & Loss report to CSV/Excel format."""
    pnl = get_profit_and_loss(start_date=start_date, end_date=end_date, db=db)

    store = db.query(StoreProfile).order_by(StoreProfile.id.asc()).first()
    store_title = (store.store_name if store else "MEDICAL STORE ERP").upper()

    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([f"{store_title} - PROFIT & LOSS STATEMENT"])
    writer.writerow(["Period", pnl["summary"]["period"]])
    writer.writerow([])
    writer.writerow(["Metric", "Amount (INR)"])
    writer.writerow(["Total Revenue / Sales (incl. GST)", pnl["summary"]["total_sales"]])
    writer.writerow(["Net Sales Before Tax", pnl["summary"]["net_sales_before_tax"]])
    writer.writerow(["Cost of Goods Sold (COGS)", pnl["summary"]["total_cogs"]])
    writer.writerow(["Gross Profit", pnl["summary"]["gross_profit"]])
    writer.writerow(["Gross Margin %", f"{pnl['summary']['gross_margin_pct']}%"])
    writer.writerow(["Discounts Given", pnl["summary"]["discounts"]])
    writer.writerow(["Total Operating Expenses", pnl["summary"]["operating_expenses"]])
    writer.writerow(["NET PROFIT", pnl["summary"]["net_profit"]])
    writer.writerow(["Net Margin %", f"{pnl['summary']['net_margin_pct']}%"])
    writer.writerow([])
    writer.writerow(["PROFIT BY MEDICINE"])
    writer.writerow(["Medicine Name", "Units Sold", "Revenue", "COGS", "Profit", "Margin %"])
    for m in pnl["profit_by_medicine"]:
        writer.writerow([m["medicine_name"], m["quantity_sold"], m["revenue"], m["cogs"], m["profit"], f"{m['margin_pct']}%"])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=profit_and_loss_{date.today()}.csv"}
    )

@router.get("/schedule-register")
def get_schedule_register(
    schedule: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db)
):
    query = (
        db.query(SaleItem, SaleInvoice)
        .join(SaleInvoice, SaleItem.invoice_id == SaleInvoice.id)
        .filter(SaleItem.schedule_type.in_(["SCHEDULE_H", "SCHEDULE_H1", "SCHEDULE_X", "NARCOTIC"]))
    )

    if schedule:
        query = query.filter(SaleItem.schedule_type == schedule)
    if start_date:
        query = query.filter(SaleInvoice.created_at >= datetime.combine(start_date, datetime.min.time()))
    if end_date:
        query = query.filter(SaleInvoice.created_at <= datetime.combine(end_date, datetime.max.time()))

    rows = query.order_by(SaleInvoice.id.desc()).all()
    results = []
    for item, inv in rows:
        results.append({
            "invoice_no": inv.invoice_no,
            "date": inv.created_at.strftime("%Y-%m-%d %H:%M") if inv.created_at else "",
            "customer_name": inv.customer_name,
            "customer_phone": inv.customer_phone,
            "doctor_name": inv.doctor_name or "Not Specified",
            "doctor_reg_no": inv.doctor_reg_no or "N/A",
            "medicine_name": item.medicine_name,
            "schedule_type": item.schedule_type,
            "batch_no": item.batch_no,
            "expiry_date": item.expiry_date.isoformat() if item.expiry_date else "",
            "quantity_sold": f"{item.quantity} {item.unit_type}",
            "amount": item.total_price
        })

    return results

@router.get("/gst-summary")
def get_gst_summary(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db)
):
    query = (
        db.query(SaleItem, SaleInvoice)
        .join(SaleInvoice, SaleItem.invoice_id == SaleInvoice.id)
        .filter(SaleInvoice.status != "CANCELLED")
    )

    if start_date:
        query = query.filter(SaleInvoice.created_at >= datetime.combine(start_date, datetime.min.time()))
    if end_date:
        query = query.filter(SaleInvoice.created_at <= datetime.combine(end_date, datetime.max.time()))

    items = query.all()
    by_rate = {}
    for item, invoice in items:
        ratio = _invoice_discount_ratio(invoice)
        row = by_rate.setdefault(item.gst_rate, {"gross": 0.0, "tax": 0.0})
        row["gross"] += item.total_price * ratio
        row["tax"] += item.gst_amount * ratio

    summary = []
    total_tax = 0.0
    total_sales = 0.0

    for rate, values in by_rate.items():
        gross = values["gross"]
        tax = values["tax"]
        taxable_value = gross - tax
        cgst = tax / 2.0
        sgst = tax / 2.0
        total_tax += tax
        total_sales += gross
        summary.append({
            "gst_rate": rate,
            "taxable_value": round(taxable_value, 2),
            "cgst": round(cgst, 2),
            "sgst": round(sgst, 2),
            "total_gst": round(tax, 2),
            "gross_amount": round(gross, 2)
        })

    return {
        "slabs": summary,
        "total_sales": round(total_sales, 2),
        "total_tax_collected": round(total_tax, 2)
    }
