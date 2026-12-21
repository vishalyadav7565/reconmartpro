import sys
import asyncio
from pathlib import Path

# Add root directory
workspace_root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(workspace_root))

import httpx
from backend.app.main import app

async def run_tests():
    print("[INFO] Starting test suite...", flush=True)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        print("[INFO] Client created, calling ping...", flush=True)
        # Test 1: Ping
        r = await client.get("/api/system/ping")
        assert r.status_code == 200, f"Ping failed: {r.text}"
        print("[TEST 1 PASSED] Ping:", r.json()["project"], flush=True)

        # Test 2: Network Info & QR Code
        r = await client.get("/api/system/network-info")
        assert r.status_code == 200
        data = r.json()
        assert "local_ip" in data and "qr_code_data_url" in data
        print("[TEST 2 PASSED] Network IP:", data["local_ip"], "| QR Data Length:", len(data["qr_code_data_url"]))

        # Test 3: List Medicines
        r = await client.get("/api/medicines")
        assert r.status_code == 200
        meds = r.json()
        assert len(meds) >= 10
        print(f"[TEST 3 PASSED] Listed {len(meds)} medicines from database.")

        # Test 4: Barcode lookup for Dolo 650
        r = await client.get("/api/medicines/barcode/890103001001")
        assert r.status_code == 200
        dolo = r.json()
        assert dolo["name"] == "Dolo 650 Tablet"
        print("[TEST 4 PASSED] Barcode lookup for 890103001001:", dolo["name"])

        # Test 5: Checkout (Sale) with FEFO allocation
        checkout_payload = {
            "customer_name": "Test Customer",
            "customer_phone": "9998887776",
            "doctor_name": "Dr. Sharma",
            "doctor_reg_no": "MCI-48291",
            "payment_mode": "CASH",
            "discount_amount": 5.0,
            "source": "DESKTOP",
            "items": [
                {
                    "medicine_id": dolo["id"],
                    "unit_type": "STRIP",
                    "quantity": 1,
                    "discount_percent": 0.0
                }
            ]
        }
        r = await client.post("/api/sales/checkout", json=checkout_payload)
        assert r.status_code == 201, f"Checkout failed: {r.text}"
        inv = r.json()
        assert inv["grand_total"] > 0
        print(f"[TEST 5 PASSED] Checkout Invoice created: {inv['invoice_no']} (Grand Total: Rs. {inv['grand_total']})")

        # Test 6: Sync pull
        r = await client.post("/api/sync/pull", json={"device_id": "test_android_device", "since_revision": 0})
        assert r.status_code == 200
        sync_data = r.json()
        assert sync_data["server_revision"] > 0
        print(f"[TEST 6 PASSED] Sync pull successful. Server revision: {sync_data['server_revision']}")

        # Test 7: Dashboard metrics
        r = await client.get("/api/reports/dashboard")
        assert r.status_code == 200
        dash = r.json()
        print(f"[TEST 7 PASSED] Dashboard active: Today's sales = Rs. {dash['today']['total_sales']}")

        print("\n[SUCCESS] ALL 7 API ENDPOINTS AND BUSINESS LOGIC TESTS PASSED PERFECTLY!")

if __name__ == "__main__":
    asyncio.run(run_tests())
