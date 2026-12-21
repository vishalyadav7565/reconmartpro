import sys
from pathlib import Path
import uvicorn

# Configure UTF-8 encoding for Windows console to handle emojis safely
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# Add current workspace root and venv site-packages to sys.path
workspace_root = Path(__file__).resolve().parent.parent
if str(workspace_root) not in sys.path:
    sys.path.insert(0, str(workspace_root))

venv_site_packages = workspace_root / "venv" / "Lib" / "site-packages"
if venv_site_packages.exists() and str(venv_site_packages) not in sys.path:
    sys.path.insert(0, str(venv_site_packages))

if __name__ == "__main__":
    from backend.app.core.config import settings, get_local_ip
    local_ip = get_local_ip()
    print("=" * 60)
    print(f"[SERVER] {settings.PROJECT_NAME} (FastAPI Server)")
    print(f"[*] Running locally at:    http://localhost:{settings.PORT}")
    print(f"[*] Wi-Fi Local Access at: http://{local_ip}:{settings.PORT}")
    print(f"[*] Swagger Docs at:       http://localhost:{settings.PORT}/docs")
    print("=" * 60)

    uvicorn.run(
        "backend.app.main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=False
    )
