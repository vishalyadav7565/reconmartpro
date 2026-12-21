import socket
import os
from pathlib import Path
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = Path(os.environ.get("MEDICAL_STORE_DATA_DIR", str(BASE_DIR)))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "medical_store.db"

def get_local_ip() -> str:
    """Detect the local Wi-Fi / LAN IP address of this host."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.05)
        s.connect(('192.168.1.1', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'

class Settings(BaseModel):
    PROJECT_NAME: str = "PharmaCare Pro - Medical Store Management"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    HOST: str = os.environ.get("MEDICAL_STORE_HOST", "0.0.0.0")
    PORT: int = int(os.environ.get("MEDICAL_STORE_PORT", "8000"))
    DATABASE_URL: str = f"sqlite:///{DB_PATH}"
    CORS_ORIGINS: list[str] = ["*"]

settings = Settings()
