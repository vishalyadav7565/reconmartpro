import json
from sqlalchemy import text
from backend.app.core.database import SessionLocal, Base, engine
import backend.app.models  # Ensure all ORM models are registered in Base.metadata
from backend.app.models.user import User, hash_password


def _ensure_user_session_columns():
    """Safely add single-device session columns to existing SQLite users table."""
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
        alter_stmts = {
            "active_device_id": "ALTER TABLE users ADD COLUMN active_device_id VARCHAR(120)",
            "active_device_name": "ALTER TABLE users ADD COLUMN active_device_name VARCHAR(150)",
            "active_session_token": "ALTER TABLE users ADD COLUMN active_session_token VARCHAR(128)",
            "last_login_at": "ALTER TABLE users ADD COLUMN last_login_at DATETIME",
        }
        for col_name, stmt in alter_stmts.items():
            if col_name not in cols:
                conn.execute(text(stmt))

def _ensure_doctor_master_columns():
    """Add doctor master fields to databases created by earlier app versions."""
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(doctors)")).fetchall()}
        if "clinic_name" not in cols:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN clinic_name VARCHAR(200) DEFAULT ''"))
            if "clinic_hospital" in cols:
                conn.execute(text(
                    "UPDATE doctors SET clinic_name = clinic_hospital "
                    "WHERE clinic_name IS NULL OR clinic_name = ''"
                ))
        if "is_active" not in cols:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1"))

def _ensure_pricing_columns():
    """Add product discounts and accurate sales profit fields to existing SQLite databases."""
    additions = {
        "medicines": {
            "default_discount_type": "ALTER TABLE medicines ADD COLUMN default_discount_type VARCHAR(10) NOT NULL DEFAULT 'PERCENT'",
            "default_discount_value": "ALTER TABLE medicines ADD COLUMN default_discount_value FLOAT NOT NULL DEFAULT 0.0",
        },
        "sales_invoice_items": {
            "discount_type": "ALTER TABLE sales_invoice_items ADD COLUMN discount_type VARCHAR(10) NOT NULL DEFAULT 'PERCENT'",
            "discount_value": "ALTER TABLE sales_invoice_items ADD COLUMN discount_value FLOAT NOT NULL DEFAULT 0.0",
            "discount_amount": "ALTER TABLE sales_invoice_items ADD COLUMN discount_amount FLOAT NOT NULL DEFAULT 0.0",
        },
        "sales_invoices": {
            "net_sales_before_tax": "ALTER TABLE sales_invoices ADD COLUMN net_sales_before_tax FLOAT NOT NULL DEFAULT 0.0",
            "pricing_warnings_json": "ALTER TABLE sales_invoices ADD COLUMN pricing_warnings_json TEXT NOT NULL DEFAULT '[]'",
        },
    }
    with engine.begin() as conn:
        for table_name, columns in additions.items():
            existing_columns = {
                row[1] for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            for column_name, statement in columns.items():
                if column_name not in existing_columns:
                    conn.execute(text(statement))


def seed_database_if_empty():
    """
    Initialize database schema and ensure default login accounts exist.
    Does not insert sample/dummy medicines, invoices, suppliers, or expenses.
    """
    Base.metadata.create_all(bind=engine)
    _ensure_user_session_columns()
    _ensure_doctor_master_columns()
    _ensure_pricing_columns()
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            owner = User(
                username="admin",
                password_hash=hash_password("admin123"),
                full_name="Pharmacy Owner (Admin)",
                role="OWNER",
                permissions_json=json.dumps({
                    "pos": True, "stock_check": True, "purchases": True,
                    "pnl": True, "staff_mgmt": True, "expenses": True, "backup": True
                }),
                is_active=True
            )
            staff = User(
                username="pharmacist",
                password_hash=hash_password("staff123"),
                full_name="Counter Pharmacist",
                role="STAFF",
                permissions_json=json.dumps({
                    "pos": True, "stock_check": True, "purchases": False,
                    "pnl": False, "staff_mgmt": False, "expenses": False, "backup": False
                }),
                is_active=True
            )
            db.add_all([owner, staff])
            db.commit()
            print("[INFO] Created default Owner ('admin' / 'admin123') and Staff ('pharmacist' / 'staff123')")
    except Exception as e:
        db.rollback()
        print(f"[ERROR] Error initializing database: {e}")
    finally:
        db.close()
