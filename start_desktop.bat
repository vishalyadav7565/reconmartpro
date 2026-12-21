@echo off
TITLE Medical Store - Desktop Application
COLOR 0A
cd /d "%~dp0"

echo ======================================================================
echo            MEDICAL STORE - DESKTOP APPLICATION LAUNCHER
echo ======================================================================
echo.
echo [1/3] Checking Python Virtual Environment ^& Database...
call .\venv\Scripts\python.exe -c "from backend.database.seed_data import seed_database_if_empty; seed_database_if_empty()"
if errorlevel 1 (
    echo [ERROR] Python environment or database check failed.
    pause
    exit /b 1
)

if not exist "desktop\dist\index.html" (
    echo.
    echo [2/3] Building Desktop UI bundle...
    call npm --prefix desktop run build
    if errorlevel 1 (
        echo [ERROR] Desktop UI build failed.
        pause
        exit /b 1
    )
) else (
    echo.
    echo [2/3] Desktop UI bundle is ready.
)

echo.
echo [3/3] Launching Native Desktop App Window (Backend auto-managed)...
echo       Close the Desktop App window anytime to stop the backend safely.
echo ======================================================================

cd /d "%~dp0desktop"
call .\node_modules\.bin\electron.cmd .
