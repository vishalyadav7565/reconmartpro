$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$python = Join-Path $root 'venv\Scripts\python.exe'
$entryPoint = Join-Path $root 'backend\run_server.py'
$distPath = Join-Path $root 'backend\dist'
$workPath = Join-Path $root 'backend\build\pyinstaller'

if (-not (Test-Path $python)) {
    throw "Project virtual environment not found: $python"
}

$pyInstallerArgs = @(
    '--noconfirm',
    '--onedir',
    '--name', 'medical-store-server',
    '--distpath', $distPath,
    '--workpath', $workPath,
    '--hidden-import', 'backend.app.main',
    '--collect-submodules', 'backend.app',
    '--collect-all', 'rapidocr_onnxruntime',
    '--collect-all', 'onnxruntime',
    '--collect-all', 'cv2',
    '--collect-all', 'pymupdf',
    $entryPoint
)

Push-Location $root
try {
    & $python -m PyInstaller @pyInstallerArgs
    if ($LASTEXITCODE -ne 0) {
        throw "PyInstaller failed with exit code $LASTEXITCODE."
    }

    $executable = Join-Path $distPath 'medical-store-server\medical-store-server.exe'
    if (-not (Test-Path $executable)) {
        throw "Expected backend executable was not created: $executable"
    }
    Write-Output "Backend ready: $executable"
}
finally {
    Pop-Location
}
