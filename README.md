# 🏥 PharmaCare Pro - Medical Store Management System

A production-ready, offline-first Medical Store Management System engineered for retail and hospital pharmacies. Built to operate 100% locally without requiring an active internet connection.

The desktop computer acts as the **central local server and database host**, while Android mobile devices connect over the **same local Wi-Fi network** with local SQLite replication and bidirectional delta synchronization.

---

## 🏗 System Architecture

```mermaid
graph TD
    subgraph "Pharmacy Counter (Main Host Machine)"
        DesktopUI["React.js + Tailwind CSS UI<br/>(Electron Shell / Chrome)"]
        FastAPIServer["Python FastAPI Server<br/>(0.0.0.0:8000)"]
        MainDB[("Master SQLite Database<br/>(WAL Mode + Foreign Keys)")]
        SyncEngine["Delta Sync & FEFO Engine"]

        DesktopUI <-->|REST / IPC| FastAPIServer
        FastAPIServer <--> SyncEngine
        SyncEngine <--> MainDB
    end

    subgraph "Local Wi-Fi Network (Zero Internet Required)"
        Router(("Local Wi-Fi Router<br/>(192.168.x.x)"))
    end

    subgraph "Mobile Terminals (Android Handhelds)"
        FlutterApp["Flutter Mobile App<br/>(Counter Billing & Shelf Audits)"]
        MobileDB[("Local SQLite Database<br/>(sqflite Replica)")]
        CameraScanner["Camera Barcode & QR Scanner<br/>(mobile_scanner)"]

        FlutterApp <--> MobileDB
        FlutterApp <--> CameraScanner
    end

    FastAPIServer <===>|Local Wi-Fi REST| Router
    Router <===>|Local Wi-Fi REST| FlutterApp
```

---

## 🛠 Technology Stack

| Layer | Technology | Key Capabilities |
| :--- | :--- | :--- |
| **Desktop Shell** | Electron | Native window management, printer control, backend lifecycle |
| **Desktop Frontend** | React.js, Vite, Tailwind CSS, Lucide Icons | High-speed POS counter, keyboard hotkeys (F2, F9), dark clinical UI |
| **Desktop Backend** | Python 3.13, FastAPI, Uvicorn | Async REST APIs, FEFO engine, tax calculation, QR pairing |
| **Master Database** | SQLite 3 | WAL mode, foreign keys, transactions, revision change log |
| **Mobile App** | Flutter 3.x, Dart | Cross-platform Android app, Material 3 clinical design |
| **Mobile Local DB** | SQLite (`sqflite`) | Offline storage, pending mutation queue, instant stock lookup |
| **Mobile Hardware** | `mobile_scanner` | Camera 1D barcode scanning & desktop pairing QR recognition |

---

## 🗄 Relational Database Schema

```mermaid
erDiagram
    MEDICINES ||--o{ MEDICINE_BATCHES : "has batches"
    MEDICINES ||--o{ SALES_INVOICE_ITEMS : "sold as"
    MEDICINE_BATCHES ||--o{ SALES_INVOICE_ITEMS : "dispensed from"
    SALES_INVOICES ||--o{ SALES_INVOICE_ITEMS : "contains"
    CUSTOMERS ||--o{ SALES_INVOICES : "purchases"
    DOCTORS ||--o{ SALES_INVOICES : "prescribes"
    SUPPLIERS ||--o{ MEDICINE_BATCHES : "supplies"
    SUPPLIERS ||--o{ PURCHASE_INVOICES : "bills"
    PURCHASE_INVOICES ||--o{ PURCHASE_ITEMS : "contains"
    MEDICINES ||--o{ PURCHASE_ITEMS : "ordered"
    MEDICINE_BATCHES ||--o{ STOCK_AUDIT_LOGS : "audited"

    MEDICINES {
        int id PK
        string barcode UK "EAN-13 / Code-128"
        string name
        string generic_name "Salt Composition"
        string manufacturer
        string category
        string dosage_form "Tablet, Capsule, Syrup, etc."
        string schedule_type "GENERAL, SCHEDULE_H, SCHEDULE_H1, X"
        int units_per_strip "Pack Size"
        float gst_rate "5%, 12%, 18%"
        string default_discount_type "PERCENT or FIXED per cart line"
        float default_discount_value "Default POS discount"
        int min_stock_alert "Threshold in loose units"
        string rack_location "e.g. Shelf A-2"
        boolean is_active
    }

    MEDICINE_BATCHES {
        int id PK
        int medicine_id FK
        string batch_no
        date expiry_date
        float purchase_rate_per_strip "Cost price"
        float mrp_per_strip "Printed MRP"
        float sale_rate_per_strip "Selling price"
        int quantity_strips "Whole strips in stock"
        int quantity_loose_units "Open units"
        int supplier_id FK
    }

    SALES_INVOICES {
        int id PK
        string invoice_no UK "INV-YYYYMMDD-XXXX"
        string customer_name
        string customer_phone
        string doctor_name
        string doctor_reg_no "Council registration"
        boolean prescription_required
        float subtotal
        float discount_amount
        float tax_amount "GST Total"
        float cgst_amount
        float sgst_amount
        float grand_total
        float net_sales_before_tax
        float total_profit
        string payment_mode "CASH, UPI, CARD, CREDIT"
        string source "DESKTOP or MOBILE_ANDROID"
        string client_tx_id UK "UUID for idempotent sync"
        datetime created_at
    }

    SALES_INVOICE_ITEMS {
        int id PK
        int invoice_id FK
        int medicine_id FK
        int batch_id FK
        string unit_type "STRIP or LOOSE"
        int quantity
        float unit_price
        float cost_price_per_unit
        float gst_rate
        float gst_amount
        string discount_type "PERCENT or FIXED"
        float discount_amount
        float total_price
        float profit
    }

    SYNC_CHANGE_LOG {
        int revision PK "Monotonic Sequence Counter"
        string entity_type "MEDICINE, BATCH, SALE, AUDIT"
        string entity_id
        string action "INSERT, UPDATE, DELETE"
        text payload "JSON state"
        string origin_device
        datetime timestamp
    }

    SYNC_DEVICES {
        string device_id PK "UUID"
        string device_name
        string ip_address
        int last_sync_revision
        datetime last_sync_at
        boolean is_authorized
    }
```

---

## ⚡ Core Pharmaceutical Features

### 1. First-Expiry-First-Out (FEFO) Dispensing Logic
- When a customer purchases a drug, the system **automatically identifies the earliest unexpired batch** (`expiry_date >= TODAY`).
- Prevents dead inventory and ensures patient safety by blocking expired batches from dispensing.

### 2. Strip vs. Loose Tablet Fractional Conversion
- Indian pharmacies frequently sell loose tablets (e.g., 3 tablets from a 10-tablet strip).
- When loose units in stock are insufficient, the transaction engine **automatically breaks 1 strip into `units_per_strip` loose units**, adjusting strip and loose stock counters dynamically with atomic database locking.

### 3. Schedule H / H1 / X Regulatory Compliance Register
- Under drug regulations, antibiotics and psychotropics (Schedule H, H1, X) require a valid doctor prescription.
- When an item in this category is billed, the UI flags the requirement and captures:
  - Prescribing Doctor's Name
  - State/Medical Council Registration Number
  - Patient Details
- A dedicated **Schedule Register** view allows instant export and printout for drug authority inspections.

### 4. Expiry & Low Stock Watchtower
- Batches categorized into:
  - 🚨 **Expired**: Immediate quarantine and removal.
  - ⚠️ **Critical (< 30 days)**: Return to supplier window.
  - 🟡 **Warning (30 - 60 days)**: Priority FEFO dispensing.
  - 🔵 **Low Stock**: Items below `min_stock_alert` threshold for purchase re-ordering.

### 5. Doctor Master & Prescription Compliance
- Maintain active doctor names, clinic contacts, and optional registration numbers in Doctor Master.
- Select a saved doctor in POS to link the invoice and auto-fill the registration number for Schedule H/H1 records.
- Doctor activity reporting is limited to linked invoice and Schedule H/H1 counts; no sales-based commission or payout is tracked.
- Customer billing uses batch sale prices capped at printed MRP; no doctor-linked amount is added to the invoice.

### 6. Independent POS Pricing & Profit
- Medicine records can set a default percentage or fixed-rupee discount. A fixed product discount applies once to the whole cart line, even when FEFO splits it across batches.
- Cashiers can override discounts per line and apply an additional fixed or percentage bill discount.
- Checkout enforces the printed-MRP ceiling on each unit price. Discounts that take net-of-GST revenue below recorded purchase cost are allowed but clearly warned in POS and on the completed sale.
- Invoice, daily dashboard, GST summary, and P&L profit use sales after discounts, exclude collected GST, and subtract batch purchase cost. Pricing remains independent of Doctor Master.

### 7. Windows Desktop Installer
- The Windows installer bundles the Electron interface and a standalone FastAPI backend; Python does not need to be installed on the target PC.
- Build it from the repository root with:

  ```powershell
  py -m venv venv
  .\venv\Scripts\python.exe -m pip install -r backend\requirements-build.txt
  Set-Location desktop
  npm ci
  npm run dist:win
  ```

- The generated NSIS installer is saved under `desktop/release`.
- Installed app data, SQLite database, and backups are stored in the current Windows user's application data folder, not under Program Files.
- On first launch, the app offers to import an existing SQLite database or backup. Close the previous app and preferably select a backup; the original file is left unchanged.

---

## 📡 Offline Local Wi-Fi Synchronization Protocol

The synchronization protocol is designed for resilience:

```mermaid
sequenceDiagram
    autonumber
    participant Desktop as Desktop Host (SQLite Master)
    participant Mobile as Android Mobile (Local SQLite)

    Note over Desktop, Mobile: 1. Instant Pairing via QR Code
    Desktop->>Mobile: Desktop displays Wi-Fi IP & Token QR Code
    Mobile->>Desktop: GET /api/system/ping (Handshake verified)

    Note over Desktop, Mobile: 2. Initial Bootstrap
    Mobile->>Desktop: POST /api/sync/pull (since_revision = 0)
    Desktop-->>Mobile: Full medicines & batches snapshot + Server Revision #

    Note over Desktop, Mobile: 3. Offline Mobile Operation
    Mobile->>Mobile: Cashier bills medicines offline in SQLite
    Mobile->>Mobile: Stores in offline_sales (sync_status = 'PENDING')
    Mobile->>Mobile: Locally decrements stock count

    Note over Desktop, Mobile: 4. Wi-Fi Reconnection & Bi-Directional Sync
    Mobile->>Desktop: POST /api/sync/push (offline_sales with client_tx_id UUIDs)
    Desktop->>Desktop: Idempotent transaction verification & stock sync
    Desktop-->>Mobile: SyncResponse (200 OK, pushed_sales_count)
    Mobile->>Mobile: Mark local sales as 'SYNCED'
    Mobile->>Desktop: POST /api/sync/pull (since_revision = last_known)
    Desktop-->>Mobile: Delta changes since revision #
    Mobile->>Mobile: Apply deltas to local SQLite
```

---

## 🚀 Running the System

### A. Windows Desktop Application

1. **Activate Virtual Environment & Install Dependencies**:
   ```powershell
   .\venv\Scripts\Activate.ps1
   pip install -r backend/requirements.txt
   ```

2. **Initialize Database & Realistic Pharma Seed Data**:
   ```powershell
   python -c "from backend.database.seed_data import seed_database_if_empty; seed_database_if_empty()"
   ```

3. **Start FastAPI Backend Server**:
   ```powershell
   python backend/run_server.py
   ```
   - Local Web GUI: `http://localhost:8000`
   - Wi-Fi Local Network: `http://<your-lan-ip>:8000`
   - Swagger Documentation: `http://localhost:8000/docs`

4. **Launch React Frontend**:
   ```powershell
   cd desktop
   npm install
   npm run dev
   ```
   Open `http://localhost:5173` in your browser, or run `npm run electron:dev` for the native desktop window.

### B. Android Mobile Application

1. **Navigate to Mobile App Directory**:
   ```bash
   cd mobile_app
   flutter pub get
   ```

2. **Run on Android Device or Emulator**:
   ```bash
   flutter run
   ```

3. **Build Release APK**:
   ```bash
   flutter build apk --release
   ```
   Output: `mobile_app/build/app/outputs/flutter-apk/app-release.apk`

---

## ⌨️ Desktop Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `F2` | Focus Barcode Scanner Input |
| `F3` | Navigate to Inventory & Batches |
| `F9` | Complete Bill & Print Thermal Slip |
| `Enter` (in barcode field) | Immediately add scanned item to cart |
| `Esc` | Clear search / close modals |
