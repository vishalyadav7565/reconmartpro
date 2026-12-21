import html as html_lib
from typing import Optional, List
from datetime import datetime, date
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.sale import SaleInvoice, SaleItem, Customer, Doctor
from backend.app.models.medicine import MedicineBatch
from backend.app.models.store import StoreProfile
from backend.app.schemas.sale import CheckoutInvoiceSchema
from backend.app.services.billing_service import BillingService


def _store_header(db: Session) -> dict:
    store = db.query(StoreProfile).order_by(StoreProfile.id.asc()).first()
    if not store:
        return {
            "name": "MEDICAL STORE",
            "tagline": "Licensed Pharmacy & Retail Drug Store",
            "dl_number": "N/A",
            "gstin": "N/A",
            "phone": "",
            "email": "",
            "address": "",
        }
    return {
        "name": html_lib.escape(store.store_name),
        "tagline": html_lib.escape(store.tagline or "Licensed Pharmacy & Retail Drug Store"),
        "dl_number": html_lib.escape(store.dl_number or "N/A"),
        "gstin": html_lib.escape(store.gstin or "N/A"),
        "phone": html_lib.escape(store.phone or ""),
        "email": html_lib.escape(store.email or ""),
        "address": html_lib.escape(store.address or ""),
    }

class CustomerCreate(BaseModel):
    name: str
    phone: Optional[str] = ""
    email: Optional[str] = ""
    address: Optional[str] = ""

router = APIRouter(prefix="/sales", tags=["Sales & POS"])

@router.get("/customers")
def list_customers(search: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Customer)
    if search:
        s_fmt = f"%{search.strip()}%"
        query = query.filter((Customer.name.ilike(s_fmt)) | (Customer.phone.ilike(s_fmt)))
    customers = query.order_by(Customer.name.asc()).all()
    
    # Calculate lifetime purchases for each customer
    result = []
    for c in customers:
        invoices = db.query(SaleInvoice).filter(SaleInvoice.customer_id == c.id).all()
        total_spent = sum(i.grand_total for i in invoices)
        c_dict = c.to_dict()
        c_dict["invoice_count"] = len(invoices)
        c_dict["total_spent"] = round(total_spent, 2)
        result.append(c_dict)
    return result

@router.post("/customers", status_code=201)
def create_customer(data: CustomerCreate, db: Session = Depends(get_db)):
    cust = Customer(
        name=data.name.strip(),
        phone=data.phone.strip() if data.phone else "",
        email=data.email.strip() if data.email else "",
        address=data.address.strip() if data.address else ""
    )
    db.add(cust)
    db.commit()
    db.refresh(cust)
    c_dict = cust.to_dict()
    c_dict["invoice_count"] = 0
    c_dict["total_spent"] = 0.0
    return c_dict

@router.get("/doctors")
def list_doctors(search: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Doctor).filter(Doctor.is_active.is_(True))
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            (Doctor.name.ilike(term)) |
            (Doctor.phone.ilike(term)) |
            (Doctor.reg_no.ilike(term))
        )
    doctors = query.order_by(Doctor.name.asc()).all()
    return [d.to_dict() for d in doctors]

@router.post("/checkout", status_code=201)
def checkout(data: CheckoutInvoiceSchema, db: Session = Depends(get_db)):
    """
    Process sale checkout with strict FEFO batch selection, inventory deduction,
    GST tax calculation, and offline sync log entry.
    Strictly verifies that NO expired batch is sold!
    """
    for item in data.items:
        if item.batch_id:
            batch = db.query(MedicineBatch).filter(MedicineBatch.id == item.batch_id).first()
            if batch and batch.is_expired:
                raise HTTPException(
                    status_code=400,
                    detail=f"Safety Violation: Batch {batch.batch_no} of '{batch.medicine.name}' expired on {batch.expiry_date} and CANNOT be sold!"
                )

    invoice = BillingService.process_checkout(db, data)
    return invoice.to_dict()

@router.get("/invoices")
def list_invoices(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    customer_search: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db)
):
    query = db.query(SaleInvoice)

    if start_date:
        query = query.filter(SaleInvoice.created_at >= datetime.combine(start_date, datetime.min.time()))
    if end_date:
        query = query.filter(SaleInvoice.created_at <= datetime.combine(end_date, datetime.max.time()))
    if customer_search:
        search_fmt = f"%{customer_search.strip()}%"
        query = query.filter(
            (SaleInvoice.customer_name.ilike(search_fmt)) |
            (SaleInvoice.customer_phone.ilike(search_fmt)) |
            (SaleInvoice.invoice_no.ilike(search_fmt))
        )

    invoices = query.order_by(SaleInvoice.id.desc()).offset(offset).limit(limit).all()
    return [inv.to_dict() for inv in invoices]

@router.get("/invoices/{invoice_id}")
def get_invoice(invoice_id: int, db: Session = Depends(get_db)):
    inv = db.query(SaleInvoice).filter(SaleInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return inv.to_dict()

@router.get("/invoices/{invoice_id}/receipt", response_class=HTMLResponse)
def print_receipt(invoice_id: int, db: Session = Depends(get_db)):
    """Render clean 80mm thermal receipt slip."""
    inv = db.query(SaleInvoice).filter(SaleInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")

    items_html = ""
    for it in inv.items:
        items_html += f"""
        <tr>
            <td style="text-align: left; padding: 4px 0;">
                <div style="font-weight: bold;">{it.medicine_name}</div>
                <div style="font-size: 11px; color: #555;">B.No: {it.batch_no} | Exp: {it.expiry_date} | {it.unit_type}</div>
            </td>
            <td style="text-align: center; padding: 4px 0;">{it.quantity}</td>
            <td style="text-align: right; padding: 4px 0;">Rs. {it.unit_price:.2f}</td>
            <td style="text-align: right; font-weight: bold; padding: 4px 0;">Rs. {it.total_price:.2f}</td>
        </tr>
        """

    rx_badge = ""
    if inv.prescription_required:
        rx_badge = f"""
        <div style="border: 1px dashed #d97706; background-color: #fef3c7; color: #92400e; padding: 4px; border-radius: 4px; margin: 8px 0; font-size: 11px;">
            <strong>Rx Schedule Drug Register</strong><br/>
            Dr: {inv.doctor_name or 'N/A'} (Reg: {inv.doctor_reg_no or 'N/A'})
        </div>
        """

    store_info = _store_header(db)
    html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Receipt #{inv.invoice_no}</title>
        <style>
            @media print {{ body {{ width: 80mm; margin: 0; padding: 5mm; }} @page {{ margin: 0; }} }}
            body {{ font-family: 'Courier New', Courier, monospace; width: 80mm; margin: auto; padding: 10px; color: #111; font-size: 12px; line-height: 1.3; }}
            .text-center {{ text-align: center; }} .text-right {{ text-align: right; }}
            .divider {{ border-top: 1px dashed #666; margin: 6px 0; }}
            table {{ width: 100%; border-collapse: collapse; }}
        </style>
    </head>
    <body onload="window.print()">
        <div class="text-center">
            <h2 style="margin: 0; font-size: 16px;">{store_info['name'].upper()}</h2>
            <div style="font-size: 11px;">{store_info['tagline']}</div>
            <div style="font-size: 10px;">DL No: {store_info['dl_number']} | GSTIN: {store_info['gstin']}</div>
            {f"<div style='font-size: 10px;'>Phone: {store_info['phone']}</div>" if store_info['phone'] else ''}
            {f"<div style='font-size: 10px;'>{store_info['address']}</div>" if store_info['address'] else ''}
        </div>
        <div class="divider"></div>
        <div>
            <div><strong>Inv #:</strong> {inv.invoice_no}</div>
            <div><strong>Date:</strong> {inv.created_at.strftime('%d-%b-%Y %I:%M %p') if inv.created_at else ''}</div>
            <div><strong>Customer:</strong> {inv.customer_name} ({inv.customer_phone or 'Walk-in'})</div>
            <div><strong>Mode:</strong> {inv.payment_mode} | Status: {inv.status}</div>
        </div>
        {rx_badge}
        <div class="divider"></div>
        <table>
            <thead>
                <tr style="border-bottom: 1px solid #333;">
                    <th style="text-align: left;">Item</th>
                    <th>Qty</th>
                    <th style="text-align: right;">Rate</th>
                    <th style="text-align: right;">Amt</th>
                </tr>
            </thead>
            <tbody>{items_html}</tbody>
        </table>
        <div class="divider"></div>
        <table>
            <tr><td>Subtotal:</td><td class="text-right">Rs. {inv.subtotal:.2f}</td></tr>
            <tr><td>Discount:</td><td class="text-right">-Rs. {inv.discount_amount:.2f}</td></tr>
            <tr><td>Included GST:</td><td class="text-right">Rs. {inv.tax_amount:.2f}</td></tr>
            <tr style="font-size: 14px; font-weight: bold; border-top: 1px solid #000;">
                <td style="padding-top: 4px;">NET TOTAL:</td>
                <td class="text-right" style="padding-top: 4px;">Rs. {inv.grand_total:.2f}</td>
            </tr>
        </table>
        <div class="divider"></div>
        <div class="text-center" style="font-size: 10px; margin-top: 10px;">
            Thank you! Get well soon!
        </div>
    </body>
    </html>
    """
    return HTMLResponse(content=html)

@router.get("/invoices/{invoice_id}/a4", response_class=HTMLResponse)
def print_a4_invoice(invoice_id: int, db: Session = Depends(get_db)):
    """Render full-page professional A4 Tax Invoice with full GST breakdown."""
    inv = db.query(SaleInvoice).filter(SaleInvoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invoice not found")

    items_rows = ""
    for idx, it in enumerate(inv.items, 1):
        items_rows += f"""
        <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 10px; text-align: center;">{idx}</td>
            <td style="padding: 10px;">
                <strong>{it.medicine_name}</strong>
                <div style="font-size: 11px; color: #64748b;">Schedule: {it.schedule_type}</div>
            </td>
            <td style="padding: 10px; font-family: monospace;">{it.batch_no}</td>
            <td style="padding: 10px; font-family: monospace;">{it.expiry_date}</td>
            <td style="padding: 10px; text-align: center;">{it.quantity} {it.unit_type}</td>
            <td style="padding: 10px; text-align: right; font-family: monospace;">Rs. {it.unit_price:.2f}</td>
            <td style="padding: 10px; text-align: center;">{it.gst_rate}%</td>
            <td style="padding: 10px; text-align: right; font-family: monospace;">Rs. {it.gst_amount:.2f}</td>
            <td style="padding: 10px; text-align: right; font-family: monospace; font-weight: bold;">Rs. {it.total_price:.2f}</td>
        </tr>
        """

    store_info = _store_header(db)
    html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Tax Invoice - {inv.invoice_no}</title>
        <style>
            @media print {{ @page {{ margin: 15mm; size: A4; }} body {{ margin: 0; }} }}
            body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 20px; font-size: 13px; }}
            .header-box {{ display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 15px; margin-bottom: 20px; }}
            table {{ width: 100%; border-collapse: collapse; margin-top: 15px; }}
            th {{ background: #f1f5f9; padding: 10px; text-align: left; font-size: 12px; color: #475569; }}
        </style>
    </head>
    <body onload="window.print()">
        <div class="header-box">
            <div>
                <h1 style="margin: 0; color: #1e40af; font-size: 22px;">{store_info['name'].upper()}</h1>
                <div style="font-size: 12px; color: #64748b;">{store_info['tagline']}</div>
                <div style="font-size: 12px; margin-top: 4px;">Drug Lic. No: <strong>{store_info['dl_number']}</strong> | GSTIN: <strong>{store_info['gstin']}</strong></div>
                <div style="font-size: 12px;">{' | '.join(x for x in [store_info['phone'], store_info['email'], store_info['address']] if x)}</div>
            </div>
            <div style="text-align: right;">
                <h2 style="margin: 0; color: #0f172a; font-size: 18px;">TAX INVOICE</h2>
                <div style="font-size: 14px; font-family: monospace; font-weight: bold; color: #2563eb;">{inv.invoice_no}</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Date: {inv.created_at.strftime('%d-%b-%Y %I:%M %p') if inv.created_at else ''}</div>
                <div style="font-size: 12px;">Payment Mode: <strong>{inv.payment_mode}</strong></div>
            </div>
        </div>

        <div style="display: flex; justify-content: space-between; background: #f8fafc; padding: 12px 16px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 20px;">
            <div>
                <div style="font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: bold;">Customer Information</div>
                <div style="font-size: 14px; font-weight: bold;">{inv.customer_name}</div>
                <div style="font-size: 12px; color: #64748b;">Phone: {inv.customer_phone or 'N/A'}</div>
            </div>
            <div>
                <div style="font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: bold;">Prescribing Doctor Details</div>
                <div style="font-size: 14px; font-weight: bold;">{inv.doctor_name or 'N/A (OTC / General)'}</div>
                <div style="font-size: 12px; color: #64748b;">Council Reg. #: {inv.doctor_reg_no or 'N/A'}</div>
            </div>
        </div>

        <table>
            <thead>
                <tr>
                    <th style="width: 30px; text-align: center;">#</th>
                    <th>Medicine Description</th>
                    <th>Batch</th>
                    <th>Exp. Date</th>
                    <th style="text-align: center;">Qty</th>
                    <th style="text-align: right;">Rate</th>
                    <th style="text-align: center;">GST %</th>
                    <th style="text-align: right;">GST Amt</th>
                    <th style="text-align: right;">Total Amount</th>
                </tr>
            </thead>
            <tbody>
                {items_rows}
            </tbody>
        </table>

        <div style="display: flex; justify-content: space-between; margin-top: 25px;">
            <div style="max-width: 380px; font-size: 11px; color: #64748b;">
                <strong>Terms & Conditions:</strong><br/>
                1. Medicines once sold cannot be returned without original cash memo.<br/>
                2. Schedule H & H1 drugs are dispensed strictly against a registered medical practitioner's prescription.<br/>
                3. Store drugs as per manufacturer temperature guidelines.
            </div>
            <div style="width: 280px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                    <span>Gross Subtotal:</span><strong style="font-family: monospace;">Rs. {inv.subtotal:.2f}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                    <span>Discount:</span><span style="font-family: monospace; color: #dc2626;">-Rs. {inv.discount_amount:.2f}</span>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                    <span>CGST (Central):</span><span style="font-family: monospace;">Rs. {inv.cgst_amount:.2f}</span>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                    <span>SGST (State):</span><span style="font-family: monospace;">Rs. {inv.sgst_amount:.2f}</span>
                </div>
                <div style="display: flex; justify-content: space-between; border-top: 2px solid #0f172a; padding-top: 8px; font-size: 16px;">
                    <strong>Net Total:</strong><strong style="font-family: monospace; color: #1e40af;">Rs. {inv.grand_total:.2f}</strong>
                </div>
            </div>
        </div>

        <div style="display: flex; justify-content: space-between; margin-top: 60px; padding-top: 20px;">
            <div style="text-align: center; width: 200px; border-top: 1px dashed #94a3b8; font-size: 12px; padding-top: 5px;">
                Customer Signature
            </div>
            <div style="text-align: center; width: 200px; border-top: 1px dashed #94a3b8; font-size: 12px; padding-top: 5px;">
                Authorized Pharmacist
            </div>
        </div>
    </body>
    </html>
    """
    return HTMLResponse(content=html)
