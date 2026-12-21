import unittest
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.core.database import Base
import backend.app.models  # Register all SQLAlchemy models
from backend.app.api.doctors import (
    create_doctor,
    deactivate_doctor,
    doctor_activity_report,
    list_doctors,
    update_doctor,
)
from backend.app.api.medicines import create_medicine, update_medicine
from backend.app.api.reports import dashboard_metrics, get_gst_summary, get_profit_and_loss
from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.sale import Doctor
from backend.app.schemas.doctor import DoctorCreate, DoctorUpdate
from backend.app.schemas.medicine import MedicineCreateSchema, MedicineUpdateSchema
from backend.app.schemas.sale import CartItemSchema, CheckoutInvoiceSchema
from backend.app.services.billing_service import BillingService


class DoctorMasterBillingTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(bind=self.engine)
        self.session = sessionmaker(bind=self.engine)()
        self.medicine = Medicine(
            barcode="test-margin-001",
            name="Test Medicine",
            units_per_strip=10,
            gst_rate=12.0,
            schedule_type="SCHEDULE_H1",
        )
        self.doctor = Doctor(
            name="Dr Test",
            reg_no="REG-001",
            clinic_name="Test Clinic",
            clinic_hospital="Test Clinic",
        )
        self.session.add(self.doctor)
        self.session.add(self.medicine)
        self.session.flush()
        self.batch = MedicineBatch(
            medicine_id=self.medicine.id,
            batch_no="TEST-001",
            expiry_date=date.today() + timedelta(days=365),
            purchase_rate_per_strip=50.0,
            sale_rate_per_strip=90.0,
            mrp_per_strip=100.0,
            quantity_strips=5,
        )
        self.session.add(self.batch)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def checkout(self, **fields):
        items = fields.pop(
            "items",
            [CartItemSchema(medicine_id=self.medicine.id, quantity=1)],
        )
        return BillingService.process_checkout(
            self.session,
            CheckoutInvoiceSchema(
                doctor_id=self.doctor.id,
                items=items,
                **fields,
            ),
        )

    def test_checkout_links_doctor_and_report_counts_schedule_invoices(self):
        invoice = self.checkout()

        self.assertEqual(invoice.doctor_id, self.doctor.id)
        self.assertEqual(invoice.doctor_name, "Dr Test")
        self.assertEqual(invoice.doctor_reg_no, "REG-001")
        self.assertEqual(invoice.grand_total, 90.0)
        self.assertLessEqual(invoice.grand_total, self.batch.mrp_per_strip)
        report = doctor_activity_report(db=self.session)
        self.assertEqual(report[0]["invoice_count"], 1)
        self.assertEqual(report[0]["schedule_invoice_count"], 1)

    def test_sale_rate_above_mrp_is_capped_before_billing(self):
        self.batch.sale_rate_per_strip = 130.0
        self.session.commit()
        invoice = self.checkout()

        self.assertEqual(invoice.items[0].unit_price, 100.0)
        self.assertEqual(invoice.grand_total, 100.0)
        self.assertLessEqual(invoice.grand_total, self.batch.mrp_per_strip)

    def test_missing_batch_mrp_blocks_billing(self):
        self.batch.mrp_per_strip = 0.0
        self.session.commit()
        with self.assertRaises(HTTPException) as error:
            self.checkout()
        self.assertIn("Printed MRP is missing", error.exception.detail)

    def test_inactive_doctor_cannot_be_used_for_checkout(self):
        self.doctor.is_active = False
        self.session.commit()
        with self.assertRaises(HTTPException) as error:
            self.checkout()
        self.assertEqual(error.exception.status_code, 400)

    def test_fixed_line_discount_is_distributed_across_fefo_batches(self):
        self.batch.quantity_strips = 1
        later_batch = MedicineBatch(
            medicine_id=self.medicine.id,
            batch_no="TEST-002",
            expiry_date=date.today() + timedelta(days=500),
            purchase_rate_per_strip=50.0,
            sale_rate_per_strip=90.0,
            mrp_per_strip=100.0,
            quantity_strips=1,
        )
        self.session.add(later_batch)
        self.session.commit()

        invoice = self.checkout(
            items=[
                CartItemSchema(
                    medicine_id=self.medicine.id,
                    quantity=2,
                    discount_type="FIXED",
                    discount_value=10.0,
                )
            ]
        )

        self.assertEqual(len(invoice.items), 2)
        self.assertEqual(sum(item.discount_amount for item in invoice.items), 10.0)
        self.assertEqual(invoice.subtotal, 170.0)
        self.assertEqual(invoice.total_cogs, 100.0)

    def test_profit_excludes_gst_and_applies_item_and_bill_discounts(self):
        invoice = self.checkout(
            items=[
                CartItemSchema(
                    medicine_id=self.medicine.id,
                    quantity=1,
                    discount_type="PERCENT",
                    discount_value=10.0,
                )
            ],
            discount_type="PERCENT",
            discount_value=10.0,
        )

        self.assertEqual(invoice.grand_total, 72.9)
        self.assertEqual(invoice.tax_amount, 7.81)
        self.assertEqual(invoice.net_sales_before_tax, 65.09)
        self.assertEqual(invoice.total_profit, 15.09)
        self.assertEqual(invoice.items[0].discount_amount, 9.0)
        pnl = get_profit_and_loss(start_date=date.today(), end_date=date.today(), db=self.session)
        dashboard = dashboard_metrics(db=self.session)
        gst = get_gst_summary(start_date=date.today(), end_date=date.today(), db=self.session)
        self.assertEqual(pnl["summary"]["gross_profit"], 15.09)
        self.assertEqual(dashboard["today"]["total_profit"], 15.09)
        self.assertEqual(gst["total_tax_collected"], 7.81)

    def test_product_discount_defaults_are_saved_and_percentage_is_capped(self):
        created = create_medicine(
            MedicineCreateSchema(
                barcode="test-discount-001",
                name="Discount Medicine",
                default_discount_type="FIXED",
                default_discount_value=5.0,
            ),
            db=self.session,
        )
        self.assertEqual(created["default_discount_type"], "FIXED")
        self.assertEqual(created["default_discount_value"], 5.0)

        updated = update_medicine(
            created["id"],
            MedicineUpdateSchema(default_discount_type="PERCENT", default_discount_value=10.0),
            db=self.session,
        )
        self.assertEqual(updated["default_discount_type"], "PERCENT")
        self.assertEqual(updated["default_discount_value"], 10.0)

        with self.assertRaises(HTTPException) as error:
            update_medicine(
                created["id"],
                MedicineUpdateSchema(default_discount_value=101.0),
                db=self.session,
            )
        self.assertEqual(error.exception.status_code, 422)

    def test_below_cost_discount_is_reported_without_changing_mrp_cap(self):
        invoice = self.checkout(
            items=[
                CartItemSchema(
                    medicine_id=self.medicine.id,
                    quantity=1,
                    discount_type="FIXED",
                    discount_value=50.0,
                )
            ]
        )

        self.assertEqual(invoice.grand_total, 40.0)
        self.assertLessEqual(invoice.items[0].unit_price, self.batch.mrp_per_strip)
        self.assertLess(invoice.total_profit, 0)
        self.assertTrue(any("below purchase cost" in warning for warning in invoice.to_dict()["pricing_warnings"]))

    def test_legacy_percentage_discount_remains_supported(self):
        invoice = self.checkout(
            items=[
                CartItemSchema(
                    medicine_id=self.medicine.id,
                    quantity=1,
                    discount_percent=10.0,
                )
            ]
        )

        self.assertEqual(invoice.subtotal, 81.0)
        self.assertEqual(invoice.items[0].discount_percent, 10.0)

    def test_doctor_crud_search_and_soft_deactivation(self):
        created = create_doctor(
            DoctorCreate(
                name="Dr New",
                phone="5550100",
                clinic_name="North Clinic",
                reg_no="REG-NEW",
            ),
            db=self.session,
        )
        self.assertEqual(created["clinic_name"], "North Clinic")
        self.assertEqual(len(list_doctors(search="North", db=self.session)), 1)

        updated = update_doctor(
            created["id"],
            DoctorUpdate(phone="5550200"),
            db=self.session,
        )
        self.assertEqual(updated["phone"], "5550200")
        inactive = deactivate_doctor(created["id"], db=self.session)
        self.assertFalse(inactive["is_active"])
        self.assertEqual(list_doctors(search="Dr New", db=self.session), [])
        self.assertEqual(len(list_doctors(search="Dr New", include_inactive=True, db=self.session)), 1)


if __name__ == "__main__":
    unittest.main()
