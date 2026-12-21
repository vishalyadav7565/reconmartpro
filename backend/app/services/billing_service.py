import json
import uuid
from datetime import datetime, date
from sqlalchemy.orm import Session
from fastapi import HTTPException
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import SaleInvoice, SaleItem, Customer, Doctor
from backend.app.models.sync import ChangeLog
from backend.app.schemas.sale import CheckoutInvoiceSchema
from backend.app.services.fefo_service import FEFOService

class BillingService:
    @staticmethod
    def generate_invoice_number(db: Session) -> str:
        today_str = datetime.now().strftime("%Y%m%d")
        prefix = f"INV-{today_str}-"
        last_inv = (
            db.query(SaleInvoice)
            .filter(SaleInvoice.invoice_no.like(f"{prefix}%"))
            .order_by(SaleInvoice.id.desc())
            .first()
        )
        if last_inv:
            try:
                seq = int(last_inv.invoice_no.split("-")[-1]) + 1
            except Exception:
                seq = 1
        else:
            seq = 1
        return f"{prefix}{seq:04d}"

    @staticmethod
    def deduct_stock_from_batch(batch: MedicineBatch, loose_units_to_deduct: int):
        """
        Deduct loose units from a batch, dynamically breaking strips into loose units when needed.
        """
        units_per_strip = batch.medicine.units_per_strip if batch.medicine else 10

        if batch.quantity_loose_units >= loose_units_to_deduct:
            batch.quantity_loose_units -= loose_units_to_deduct
        else:
            needed_from_strips = loose_units_to_deduct - batch.quantity_loose_units
            strips_to_break = (needed_from_strips + units_per_strip - 1) // units_per_strip

            if batch.quantity_strips < strips_to_break:
                raise ValueError(f"Insufficient stock in batch {batch.batch_no} to deduct {loose_units_to_deduct} units.")

            batch.quantity_strips -= strips_to_break
            batch.quantity_loose_units = (batch.quantity_loose_units + (strips_to_break * units_per_strip)) - loose_units_to_deduct

    @staticmethod
    def process_checkout(db: Session, checkout: CheckoutInvoiceSchema) -> SaleInvoice:
        # Check idempotency if client_tx_id is supplied (offline mobile sync)
        if checkout.client_tx_id:
            existing = db.query(SaleInvoice).filter(SaleInvoice.client_tx_id == checkout.client_tx_id).first()
            if existing:
                return existing

        if not checkout.items:
            raise HTTPException(status_code=400, detail="Cannot create invoice with empty items list.")
        if checkout.discount_type == "PERCENT" and checkout.discount_value > 100:
            raise HTTPException(status_code=422, detail="Bill discount percentage cannot exceed 100%.")
        for item_in in checkout.items:
            if item_in.discount_type == "PERCENT":
                percentage = item_in.discount_value if item_in.discount_value > 0 else item_in.discount_percent
                if percentage > 100:
                    raise HTTPException(status_code=422, detail="Item discount percentage cannot exceed 100%.")

        doctor = None
        if checkout.doctor_id is not None:
            doctor = db.query(Doctor).filter(Doctor.id == checkout.doctor_id).first()
            if not doctor:
                raise HTTPException(status_code=404, detail="Selected doctor was not found.")
            if not doctor.is_active:
                raise HTTPException(status_code=400, detail="Selected doctor is inactive.")
        doctor_name = (doctor.name if doctor else checkout.doctor_name or "").strip()
        doctor_reg_no = doctor.reg_no if doctor else (checkout.doctor_reg_no or "").strip()

        invoice_no = BillingService.generate_invoice_number(db)
        prescription_required = False

        total_subtotal = 0.0
        total_tax = 0.0
        total_cgst = 0.0
        total_sgst = 0.0
        total_cogs = 0.0 # Cost of goods sold
        sale_items = []

        for item_in in checkout.items:
            med = db.query(Medicine).filter(Medicine.id == item_in.medicine_id).first()
            if not med:
                raise HTTPException(status_code=404, detail=f"Medicine id {item_in.medicine_id} not found.")

            if med.schedule_type in ["SCHEDULE_H", "SCHEDULE_H1", "SCHEDULE_X", "NARCOTIC"]:
                prescription_required = True

            units_per_strip = med.units_per_strip if med.units_per_strip > 0 else 10
            is_strip = (item_in.unit_type.upper() == "STRIP")
            requested_loose_units = item_in.quantity * (units_per_strip if is_strip else 1)

            # Allocate stock via FEFO
            allocations = FEFOService.allocate_fefo_stock(
                db=db,
                medicine=med,
                requested_units=requested_loose_units,
                preferred_batch_id=item_in.batch_id
            )

            # Price all FEFO allocations before changing stock so line discounts can be
            # distributed across batches without applying a fixed discount repeatedly.
            priced_allocations = []
            raw_line_total = 0.0
            for alloc in allocations:
                batch: MedicineBatch = alloc["batch"]
                loose_allocated = alloc["units"]

                if is_strip and loose_allocated % units_per_strip == 0:
                    sold_qty = loose_allocated // units_per_strip
                    sold_unit_type = "STRIP"
                    unit_price = batch.sale_rate_per_strip
                    cost_price = batch.purchase_rate_per_strip
                else:
                    sold_qty = loose_allocated
                    sold_unit_type = "LOOSE"
                    unit_price = round(batch.sale_rate_per_strip / units_per_strip, 2)
                    cost_price = batch.purchase_rate_per_strip / units_per_strip

                mrp_unit_price = (
                    batch.mrp_per_strip
                    if sold_unit_type == "STRIP"
                    else batch.mrp_per_strip / units_per_strip
                )
                if mrp_unit_price <= 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Printed MRP is missing for batch {batch.batch_no}; billing is blocked."
                    )
                unit_price = min(unit_price, mrp_unit_price)
                raw_price = unit_price * sold_qty
                raw_line_total += raw_price
                priced_allocations.append({
                    "batch": batch,
                    "loose_allocated": loose_allocated,
                    "sold_qty": sold_qty,
                    "sold_unit_type": sold_unit_type,
                    "unit_price": unit_price,
                    "cost_price": cost_price,
                    "raw_price": raw_price,
                })

            if item_in.discount_type == "FIXED":
                line_discount_type = "FIXED"
                line_discount_value = item_in.discount_value
                requested_line_discount = item_in.discount_value
                legacy_discount_percent = 0.0
            else:
                line_discount_type = "PERCENT"
                line_discount_value = (
                    item_in.discount_value
                    if item_in.discount_value > 0
                    else item_in.discount_percent
                )
                requested_line_discount = round(raw_line_total * line_discount_value / 100.0, 2)
                legacy_discount_percent = line_discount_value

            remaining_line_discount = min(requested_line_discount, raw_line_total)
            applied_line_discount = remaining_line_discount
            for allocation_index, priced in enumerate(priced_allocations):
                batch = priced["batch"]
                loose_allocated = priced["loose_allocated"]
                sold_qty = priced["sold_qty"]
                sold_unit_type = priced["sold_unit_type"]
                unit_price = priced["unit_price"]
                cost_price = priced["cost_price"]
                raw_price = priced["raw_price"]

                if allocation_index == len(priced_allocations) - 1:
                    item_discount = remaining_line_discount
                elif raw_line_total > 0:
                    item_discount = round(applied_line_discount * raw_price / raw_line_total, 2)
                    item_discount = min(item_discount, remaining_line_discount, raw_price)
                else:
                    item_discount = 0.0
                remaining_line_discount = max(0.0, round(remaining_line_discount - item_discount, 2))
                item_total = max(0.0, raw_price - item_discount)

                BillingService.deduct_stock_from_batch(batch, loose_allocated)

                # GST Breakdown (tax included or added - standard retail is GST computed on base)
                gst_pct = med.gst_rate
                gst_amount = round(item_total * (gst_pct / (100.0 + gst_pct)), 2)
                cgst = round(gst_amount / 2.0, 2)
                sgst = round(gst_amount - cgst, 2)

                item_cogs = cost_price * sold_qty

                total_subtotal += item_total
                total_tax += gst_amount
                total_cgst += cgst
                total_sgst += sgst
                total_cogs += item_cogs

                sale_item = SaleItem(
                    medicine_id=med.id,
                    batch_id=batch.id,
                    medicine_name=med.name,
                    schedule_type=med.schedule_type,
                    batch_no=batch.batch_no,
                    expiry_date=batch.expiry_date,
                    unit_type=sold_unit_type,
                    quantity=sold_qty,
                    units_per_strip=units_per_strip,
                    equivalent_loose_units=loose_allocated,
                    unit_price=unit_price,
                    cost_price_per_unit=cost_price,
                    gst_rate=gst_pct,
                    gst_amount=gst_amount,
                    discount_type=line_discount_type,
                    discount_value=line_discount_value,
                    discount_amount=item_discount,
                    discount_percent=legacy_discount_percent,
                    total_price=item_total,
                    profit=0.0
                )
                sale_items.append(sale_item)

        if checkout.discount_value > 0:
            requested_bill_discount = (
                round(total_subtotal * checkout.discount_value / 100.0, 2)
                if checkout.discount_type == "PERCENT"
                else checkout.discount_value
            )
        else:
            requested_bill_discount = checkout.discount_amount
        overall_discount = min(requested_bill_discount, total_subtotal)
        discount_ratio = (
            max(0.0, total_subtotal - overall_discount) / total_subtotal
            if total_subtotal > 0
            else 0.0
        )
        base_total = max(0.0, round(total_subtotal - overall_discount, 2))
        grand_total = base_total
        net_sales_before_tax = round(max(0.0, total_subtotal - total_tax) * discount_ratio, 2)
        adjusted_tax = round(total_tax * discount_ratio, 2)
        adjusted_cgst = round(total_cgst * discount_ratio, 2)
        adjusted_sgst = round(total_sgst * discount_ratio, 2)

        pricing_warnings = []
        for sale_item in sale_items:
            cogs = sale_item.cost_price_per_unit * sale_item.quantity
            net_line_revenue = max(0.0, sale_item.total_price - sale_item.gst_amount) * discount_ratio
            sale_item.profit = round(net_line_revenue - cogs, 2)
            if net_line_revenue + 0.005 < cogs:
                pricing_warnings.append(
                    f"{sale_item.medicine_name} (batch {sale_item.batch_no}): "
                    f"net-of-GST selling value ₹{net_line_revenue:.2f} is below purchase cost ₹{cogs:.2f}."
                )
        total_profit = round(net_sales_before_tax - total_cogs, 2)

        # Link or create Customer record when phone is provided
        linked_customer_id = None
        clean_phone = (checkout.customer_phone or "").strip()
        clean_name = (checkout.customer_name or "Walk-in Customer").strip()
        if clean_phone:
            cust = db.query(Customer).filter(Customer.phone == clean_phone).first()
            if not cust:
                cust = Customer(name=clean_name or "Customer", phone=clean_phone)
                db.add(cust)
                db.flush()
            linked_customer_id = cust.id

        # Create Invoice
        invoice = SaleInvoice(
            invoice_no=invoice_no,
            customer_id=linked_customer_id,
            customer_name=clean_name or "Walk-in Customer",
            customer_phone=clean_phone,
            doctor_id=doctor.id if doctor else None,
            doctor_name=doctor_name,
            doctor_reg_no=doctor_reg_no,
            prescription_required=prescription_required,
            subtotal=round(total_subtotal, 2),
            discount_amount=overall_discount,
            net_sales_before_tax=net_sales_before_tax,
            tax_amount=adjusted_tax,
            cgst_amount=adjusted_cgst,
            sgst_amount=adjusted_sgst,
            grand_total=grand_total,
            total_cogs=round(total_cogs, 2),
            total_profit=total_profit,
            pricing_warnings_json=json.dumps(pricing_warnings),
            payment_mode=checkout.payment_mode.upper(),
            status="COMPLETED",
            source=checkout.source or "DESKTOP",
            client_tx_id=checkout.client_tx_id or str(uuid.uuid4()),
        )
        invoice.items = sale_items
        db.add(invoice)
        db.flush()

        # Log change to SyncChangeLog for mobile delta sync
        change = ChangeLog(
            entity_type="SALE_INVOICE",
            entity_id=str(invoice.id),
            action="INSERT",
            payload=json.dumps(invoice.to_dict()),
            origin_device=checkout.source or "DESKTOP"
        )
        db.add(change)
        db.commit()
        db.refresh(invoice)
        return invoice
