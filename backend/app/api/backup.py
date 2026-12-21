import os
import shutil
from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from backend.app.core.database import get_db, engine
from backend.app.core.config import DATA_DIR, settings
from backend.app.models.user import AuditLog

router = APIRouter(prefix="/backup", tags=["Database Backup & Restore"])

BACKUP_DIR = DATA_DIR / "backups"
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

class RestoreRequest(BaseModel):
    backup_filename: str

@router.post("/create")
def create_backup(db: Session = Depends(get_db)):
    """Create instant physical snapshot of the master SQLite database."""
    db_file = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
    if not db_file.exists():
        raise HTTPException(status_code=404, detail="Database file not found")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_name = f"pharmacare_backup_{timestamp}.db"
    dest_path = BACKUP_DIR / backup_name

    # Flush SQLite WAL to disk
    with engine.connect() as conn:
        from sqlalchemy import text
        conn.execute(text("PRAGMA wal_checkpoint(TRUNCATE);"))

    shutil.copy2(db_file, dest_path)

    size_kb = round(os.path.getsize(dest_path) / 1024, 2)

    db.add(AuditLog(
        username="admin",
        action="BACKUP",
        entity_type="SYSTEM",
        details=f"Created database snapshot {backup_name} ({size_kb} KB)",
    ))
    db.commit()

    return {
        "status": "success",
        "filename": backup_name,
        "size_kb": size_kb,
        "created_at": datetime.now().isoformat()
    }

@router.get("/list")
def list_backups():
    backups = []
    for f in BACKUP_DIR.glob("*.db"):
        stat = f.stat()
        backups.append({
            "filename": f.name,
            "size_kb": round(stat.st_size / 1024, 2),
            "created_at": datetime.fromtimestamp(stat.st_mtime).isoformat()
        })
    backups.sort(key=lambda x: x["created_at"], reverse=True)
    return backups

@router.post("/restore")
def restore_backup(req: RestoreRequest, db: Session = Depends(get_db)):
    target_backup = BACKUP_DIR / req.backup_filename
    if not target_backup.exists():
        raise HTTPException(status_code=404, detail="Backup file not found")

    db_file = Path(settings.DATABASE_URL.replace("sqlite:///", ""))

    # Close current connections
    engine.dispose()

    # Overwrite with backup
    shutil.copy2(target_backup, db_file)

    return {
        "status": "success",
        "message": f"Database successfully restored from {req.backup_filename}. Restart desktop server for fresh connection."
    }

@router.get("/download/{filename}")
def download_backup(filename: str):
    target = BACKUP_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path=target, filename=filename, media_type="application/octet-stream")
