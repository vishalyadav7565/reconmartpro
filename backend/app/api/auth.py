import json
import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.store import StoreProfile
from backend.app.models.user import User, AuditLog, hash_password

router = APIRouter(prefix="/auth", tags=["Authentication & Store Registration"])


class LoginRequest(BaseModel):
    username: str
    password: str
    device_id: Optional[str] = ""
    device_name: Optional[str] = ""


class LogoutRequest(BaseModel):
    token: Optional[str] = ""
    device_id: Optional[str] = ""
    username: Optional[str] = ""


class StoreRegisterRequest(BaseModel):
    store_name: str = Field(..., min_length=2)
    tagline: Optional[str] = "Licensed Pharmacy & Retail Drug Store"
    owner_name: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    gstin: Optional[str] = ""
    dl_number: Optional[str] = ""
    address: Optional[str] = ""
    username: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)
    device_id: Optional[str] = ""
    device_name: Optional[str] = "Desktop Master Terminal"


class StoreUpdateRequest(BaseModel):
    store_name: str = Field(..., min_length=2)
    tagline: Optional[str] = "Licensed Pharmacy & Retail Drug Store"
    owner_name: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    gstin: Optional[str] = ""
    dl_number: Optional[str] = ""
    address: Optional[str] = ""


class UserCreateRequest(BaseModel):
    username: str
    password: str
    full_name: str
    role: str = Field(default="STAFF")  # OWNER or STAFF
    permissions: Optional[dict] = None


class PermissionUpdateRequest(BaseModel):
    role: Optional[str] = None
    permissions: Optional[dict] = None
    is_active: Optional[bool] = None


def _get_store_dict(db: Session) -> dict:
    store = db.query(StoreProfile).order_by(StoreProfile.id.asc()).first()
    if not store:
        return {
            "id": None,
            "store_name": "Medical Store ERP",
            "tagline": "Licensed Pharmacy & Retail Drug Store",
            "owner_name": "",
            "phone": "",
            "email": "",
            "gstin": "",
            "dl_number": "",
            "address": "",
            "is_registered": False,
        }
    return store.to_dict()


@router.get("/store")
def get_store_profile(db: Session = Depends(get_db)):
    store_dict = _get_store_dict(db)
    return {
        "is_registered": bool(store_dict.get("is_registered", False)),
        "store": store_dict,
    }


@router.post("/register-store", status_code=201)
def register_medical_store(req: StoreRegisterRequest, request: Request, db: Session = Depends(get_db)):
    """
    Register the Medical Store profile (which sets the software/application name)
    and configure the primary Owner login account locked to this device.
    """
    clean_store_name = req.store_name.strip()
    clean_username = req.username.strip()
    client_ip = request.client.host if request.client else "127.0.0.1"
    device_id = (req.device_id or "").strip() or f"ip:{client_ip}"
    device_name = (req.device_name or "").strip() or "Desktop Master Terminal"

    store = db.query(StoreProfile).order_by(StoreProfile.id.asc()).first()
    if not store:
        store = StoreProfile(
            store_name=clean_store_name,
            tagline=(req.tagline or "Licensed Pharmacy & Retail Drug Store").strip(),
            owner_name=(req.owner_name or "").strip(),
            phone=(req.phone or "").strip(),
            email=(req.email or "").strip(),
            gstin=(req.gstin or "").strip().upper(),
            dl_number=(req.dl_number or "").strip().upper(),
            address=(req.address or "").strip(),
            is_registered=True,
        )
        db.add(store)
    else:
        store.store_name = clean_store_name
        store.tagline = (req.tagline or store.tagline or "Licensed Pharmacy & Retail Drug Store").strip()
        store.owner_name = (req.owner_name or "").strip()
        store.phone = (req.phone or "").strip()
        store.email = (req.email or "").strip()
        store.gstin = (req.gstin or "").strip().upper()
        store.dl_number = (req.dl_number or "").strip().upper()
        store.address = (req.address or "").strip()
        store.is_registered = True

    owner_perms = json.dumps({
        "pos": True, "stock_check": True, "purchases": True,
        "pnl": True, "staff_mgmt": True, "expenses": True, "backup": True,
    })

    # Find matching user or upgrade the default unconfigured 'admin' account
    user = db.query(User).filter(User.username == clean_username).first()
    if not user:
        default_admin = db.query(User).filter(User.username == "admin").first()
        if default_admin and not default_admin.active_session_token:
            user = default_admin
            user.username = clean_username
        else:
            user = User(username=clean_username, password_hash=hash_password(req.password))
            db.add(user)

    user.password_hash = hash_password(req.password)
    user.full_name = (req.owner_name or clean_store_name).strip()
    user.role = "OWNER"
    user.permissions_json = owner_perms
    user.is_active = True

    # Bind single-device session on registration
    session_token = str(uuid.uuid4())
    user.active_device_id = device_id
    user.active_device_name = device_name
    user.active_session_token = session_token
    user.last_login_at = datetime.utcnow()

    db.flush()
    db.add(AuditLog(
        user_id=user.id,
        username=user.username,
        action="REGISTER_STORE",
        entity_type="STORE",
        entity_id=str(store.id),
        details=f"Registered Medical Store '{clean_store_name}' on device {device_name}",
        ip_address=client_ip,
    ))
    db.commit()
    db.refresh(store)
    db.refresh(user)

    return {
        "status": "success",
        "store": store.to_dict(),
        "user": user.to_dict(),
        "token": session_token,
        "device_id": device_id,
    }


@router.put("/store")
def update_store_profile(req: StoreUpdateRequest, db: Session = Depends(get_db)):
    store = db.query(StoreProfile).order_by(StoreProfile.id.asc()).first()
    if not store:
        store = StoreProfile(store_name=req.store_name.strip(), is_registered=True)
        db.add(store)

    store.store_name = req.store_name.strip()
    store.tagline = (req.tagline or "Licensed Pharmacy & Retail Drug Store").strip()
    store.owner_name = (req.owner_name or "").strip()
    store.phone = (req.phone or "").strip()
    store.email = (req.email or "").strip()
    store.gstin = (req.gstin or "").strip().upper()
    store.dl_number = (req.dl_number or "").strip().upper()
    store.address = (req.address or "").strip()
    store.is_registered = True

    db.commit()
    db.refresh(store)
    return {"status": "success", "store": store.to_dict()}


@router.post("/login")
def login(req: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == req.username.strip(), User.is_active == True).first()
    if not user or not user.verify_password(req.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    client_ip = request.client.host if request.client else "127.0.0.1"
    device_id = (req.device_id or "").strip() or f"ip:{client_ip}"
    device_name = (req.device_name or "").strip() or f"Device ({client_ip})"

    # Enforce strict single-device login: one account/password -> one active device only
    if user.active_session_token and user.active_device_id and user.active_device_id != device_id:
        active_label = user.active_device_name or user.active_device_id
        raise HTTPException(
            status_code=409,
            detail=f"Multiple device login blocked: '{user.username}' is already logged in on '{active_label}'. Please logout from that device first."
        )

    session_token = str(uuid.uuid4())
    user.active_device_id = device_id
    user.active_device_name = device_name
    user.active_session_token = session_token
    user.last_login_at = datetime.utcnow()

    db.add(AuditLog(
        user_id=user.id,
        username=user.username,
        action="LOGIN",
        entity_type="USER",
        entity_id=str(user.id),
        details=f"User {user.username} logged in on {device_name} ({device_id})",
        ip_address=client_ip,
    ))
    db.commit()
    db.refresh(user)

    return {
        "status": "success",
        "user": user.to_dict(),
        "token": session_token,
        "device_id": device_id,
        "store": _get_store_dict(db),
    }


@router.post("/logout")
def logout(req: LogoutRequest, request: Request, db: Session = Depends(get_db)):
    user = None
    if req.token:
        user = db.query(User).filter(User.active_session_token == req.token.strip()).first()
    if not user and req.username and req.device_id:
        user = db.query(User).filter(
            User.username == req.username.strip(),
            User.active_device_id == req.device_id.strip(),
        ).first()

    if user:
        client_ip = request.client.host if request.client else "127.0.0.1"
        prev_device = user.active_device_name or user.active_device_id or "Unknown"
        user.active_device_id = None
        user.active_device_name = None
        user.active_session_token = None
        db.add(AuditLog(
            user_id=user.id,
            username=user.username,
            action="LOGOUT",
            entity_type="USER",
            entity_id=str(user.id),
            details=f"User {user.username} logged out from {prev_device}",
            ip_address=client_ip,
        ))
        db.commit()

    return {"status": "success", "message": "Logged out and device session released."}


@router.get("/session")
def validate_session(
    token: str = Query(...),
    device_id: str = Query(...),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(
        User.active_session_token == token.strip(),
        User.active_device_id == device_id.strip(),
        User.is_active == True,
    ).first()
    if not user:
        return {"valid": False, "user": None, "store": _get_store_dict(db)}
    return {"valid": True, "user": user.to_dict(), "store": _get_store_dict(db)}


@router.post("/users/{user_id}/force-logout")
def force_logout_user(user_id: int, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    prev_device = user.active_device_name or user.active_device_id or "None"
    user.active_device_id = None
    user.active_device_name = None
    user.active_session_token = None

    client_ip = request.client.host if request.client else "127.0.0.1"
    db.add(AuditLog(
        user_id=user.id,
        username="admin",
        action="FORCE_LOGOUT",
        entity_type="USER",
        entity_id=str(user.id),
        details=f"Released device lock for {user.username} (was on {prev_device})",
        ip_address=client_ip,
    ))
    db.commit()
    db.refresh(user)
    return {"status": "success", "user": user.to_dict()}


@router.get("/users")
def list_users(db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.asc()).all()
    return [u.to_dict() for u in users]


@router.post("/users", status_code=201)
def create_user(req: UserCreateRequest, request: Request, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.username == req.username.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")

    default_perms = {
        "pos": True,
        "stock_check": True,
        "purchases": req.role.upper() == "OWNER",
        "pnl": req.role.upper() == "OWNER",
        "staff_mgmt": req.role.upper() == "OWNER",
        "expenses": req.role.upper() == "OWNER",
    }

    user = User(
        username=req.username.strip(),
        password_hash=hash_password(req.password),
        full_name=req.full_name.strip(),
        role=req.role.upper(),
        permissions_json=json.dumps(req.permissions or default_perms),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    client_ip = request.client.host if request.client else "127.0.0.1"
    db.add(AuditLog(
        user_id=user.id,
        username="admin",
        action="CREATE_USER",
        entity_type="USER",
        entity_id=str(user.id),
        details=f"Created user {user.username} ({user.role})",
        ip_address=client_ip,
    ))
    db.commit()

    return user.to_dict()


@router.put("/users/{user_id}")
def update_user_permissions(user_id: int, req: PermissionUpdateRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if req.role:
        user.role = req.role.upper()
    if req.permissions:
        user.permissions_json = json.dumps(req.permissions)
    if req.is_active is not None:
        user.is_active = req.is_active
        if not req.is_active:
            user.active_device_id = None
            user.active_device_name = None
            user.active_session_token = None

    db.commit()
    db.refresh(user)
    return user.to_dict()


@router.get("/audit-logs")
def get_audit_logs(limit: int = 100, db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(limit).all()
    return [l.to_dict() for l in logs]
