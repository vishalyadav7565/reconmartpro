from django.db import models

class Medicine(models.Model):
    barcode = models.CharField(max_length=50, unique=True, db_index=True)
    name = models.CharField(max_length=200)
    salt_composition = models.CharField(max_length=255, blank=True)
    hsn_code = models.CharField(max_length=20, default="3004")
    schedule_type = models.CharField(max_length=10, default="GENERAL")  # GENERAL, H, H1, X
    units_per_strip = models.PositiveIntegerField(default=10)
    gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=12.00)

    def __str__(self):
        return f"{self.name} ({self.barcode})"

class MedicineBatch(models.Model):
    medicine = models.ForeignKey(Medicine, on_delete=models.CASCADE, related_name="batches")
    batch_no = models.CharField(max_length=50)
    expiry_date = models.DateField(db_index=True)
    cost_price = models.DecimalField(max_digits=10, decimal_places=2)   # Effective purchase cost per strip
    sell_price = models.DecimalField(max_digits=10, decimal_places=2)   # MRP / Selling price per strip
    quantity_strips = models.PositiveIntegerField(default=0)
    loose_units = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["expiry_date"]  # Default FEFO order
        unique_together = ("medicine", "batch_no")

class SaleInvoice(models.Model):
    invoice_no = models.CharField(max_length=30, unique=True)
    customer_name = models.CharField(max_length=150, blank=True)
    doctor_name = models.CharField(max_length=150, blank=True)  # Required for Schedule H/H1
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    total_profit = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

class SaleItem(models.Model):
    invoice = models.ForeignKey(SaleInvoice, on_delete=models.CASCADE, related_name="items")
    batch = models.ForeignKey(MedicineBatch, on_delete=models.PROTECT)
    unit_type = models.CharField(max_length=10, choices=[("STRIP", "Strip"), ("LOOSE", "Loose")])
    quantity = models.PositiveIntegerField()
    sell_price = models.DecimalField(max_digits=10, decimal_places=2)
    cost_price = models.DecimalField(max_digits=10, decimal_places=2)   # Snapshot for accurate profit reports