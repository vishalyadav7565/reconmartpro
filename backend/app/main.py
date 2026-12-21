from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.core.database import Base, engine
import backend.app.models # Register all models in SQLAlchemy
from backend.app.api.auth import router as auth_router
from backend.app.api.medicines import router as medicines_router
from backend.app.api.purchases import router as purchases_router
from backend.app.api.sales import router as sales_router
from backend.app.api.doctors import router as doctors_router
from backend.app.api.returns import router as returns_router
from backend.app.api.inventory import router as inventory_router
from backend.app.api.expenses import router as expenses_router
from backend.app.api.reports import router as reports_router
from backend.app.api.backup import router as backup_router
from backend.app.api.sync import router as sync_router
from backend.app.api.system import router as system_router
from backend.app.services.invoice_scanner_service import get_ocr_engine
from backend.database.seed_data import seed_database_if_empty

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema is created
    Base.metadata.create_all(bind=engine)
    # Seed initial clinical & pharmaceutical data
    seed_database_if_empty()
    # Preload RapidOCR ONNX models so first bill scan is fast
    try:
        get_ocr_engine()
    except Exception:
        pass
    yield

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# Enable CORS for Electron desktop app and mobile devices over local Wi-Fi
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(medicines_router, prefix=settings.API_V1_STR)
app.include_router(purchases_router, prefix=settings.API_V1_STR)
app.include_router(sales_router, prefix=settings.API_V1_STR)
app.include_router(doctors_router, prefix=settings.API_V1_STR)
app.include_router(returns_router, prefix=settings.API_V1_STR)
app.include_router(inventory_router, prefix=settings.API_V1_STR)
app.include_router(expenses_router, prefix=settings.API_V1_STR)
app.include_router(reports_router, prefix=settings.API_V1_STR)
app.include_router(backup_router, prefix=settings.API_V1_STR)
app.include_router(sync_router, prefix=settings.API_V1_STR)
app.include_router(system_router, prefix=settings.API_V1_STR)

@app.get("/")
def root():
    return {
        "status": "online",
        "app": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "system_info": "/api/system/network-info"
    }
