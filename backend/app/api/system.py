import io
import base64
import socket
from datetime import datetime
from fastapi import APIRouter
import qrcode
from backend.app.core.config import settings, get_local_ip

router = APIRouter(prefix="/system", tags=["System & Network Discovery"])

@router.get("/ping")
def ping():
    return {
        "status": "online",
        "project": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "server_time": datetime.utcnow().isoformat()
    }

@router.get("/network-info")
def get_network_info():
    ip = get_local_ip()
    port = settings.PORT
    base_url = f"http://{ip}:{port}"
    sync_url = f"{base_url}/api"

    # Generate QR Code for Mobile App Pairing
    # The QR payload contains JSON with server IP, port, and auto-pairing token
    pairing_data = f'{{"server_url":"{base_url}","api_url":"{sync_url}","ip":"{ip}","port":{port}}}'

    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_L,
        box_size=8,
        border=3,
    )
    qr.add_data(pairing_data)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0f172a", back_color="#ffffff")

    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    qr_base64 = base64.b64encode(buffer.getvalue()).decode("utf-8")

    data_url = f"data:image/png;base64,{qr_base64}"

    return {
        "hostname": socket.gethostname(),
        "local_ip": ip,
        "port": port,
        "server_url": base_url,
        "api_url": sync_url,
        "qr_code_data_url": data_url,
        "qr_code_base64": data_url,
    }
