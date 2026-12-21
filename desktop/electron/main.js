const { app, BrowserWindow, ipcMain, Notification, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.medicalstore.erp');
}
app.setName('PharmaCare Pro');

let mainWindow = null;
let pythonProcess = null;
let startedBackendHere = false;
let backendLaunchError = null;

const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = 8000;
const USE_DEV_SERVER = process.argv.includes('--dev') || process.env.ELECTRON_DEV === 'true';

// Keep only one Desktop app instance open at a time
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function checkBackendAlive() {
  return new Promise((resolve) => {
    const req = http.get(`http://${BACKEND_HOST}:${BACKEND_PORT}/`, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForBackend(timeoutMs = 30000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (backendLaunchError) return false;
    if (await checkBackendAlive()) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return false;
}

async function preparePackagedDatabase(userDataDir) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const databasePath = path.join(userDataDir, 'medical_store.db');
  if (!app.isPackaged || fs.existsSync(databasePath)) return;

  const choice = await dialog.showMessageBox({
    type: 'question',
    buttons: ['Import Existing Database', 'Start Fresh'],
    defaultId: 0,
    cancelId: 1,
    title: 'Set Up PharmaCare Pro',
    message: 'Do you want to migrate an existing medical store database?',
    detail: 'For the safest migration, close the previous app and select a database backup file. Your original file will not be changed.',
  });
  if (choice.response !== 0) return;

  const selection = await dialog.showOpenDialog({
    title: 'Select a medical store database or backup',
    properties: ['openFile'],
    filters: [{ name: 'SQLite databases', extensions: ['db', 'sqlite', 'sqlite3'] }],
  });
  if (selection.canceled || selection.filePaths.length === 0) {
    throw new Error('Database import was cancelled. Start the app again to retry or choose a fresh database.');
  }

  const sourcePath = selection.filePaths[0];
  const header = Buffer.alloc(16);
  const fileDescriptor = fs.openSync(sourcePath, 'r');
  let bytesRead;
  try {
    bytesRead = fs.readSync(fileDescriptor, header, 0, header.length, 0);
  } finally {
    fs.closeSync(fileDescriptor);
  }
  if (bytesRead !== 16 || header.toString('ascii') !== 'SQLite format 3\u0000') {
    throw new Error('The selected file is not a valid SQLite database.');
  }

  fs.copyFileSync(sourcePath, databasePath);
}

async function ensureBackendRunning() {
  const alreadyRunning = await checkBackendAlive();
  if (alreadyRunning) {
    console.log('[Electron] FastAPI backend is already running on port 8000.');
    startedBackendHere = false;
    return true;
  }

  const rootDir = path.resolve(__dirname, '..', '..');
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  const backendExecutable = app.isPackaged
    ? path.join(process.resourcesPath, 'backend', 'medical-store-server', 'medical-store-server.exe')
    : process.platform === 'win32'
      ? path.join(rootDir, 'venv', 'Scripts', 'python.exe')
      : path.join(rootDir, 'venv', 'bin', 'python');
  const backendArgs = app.isPackaged
    ? []
    : [path.join(rootDir, 'backend', 'run_server.py')];
  const backendEnv = { ...process.env, PYTHONUNBUFFERED: '1' };
  if (app.isPackaged) backendEnv.MEDICAL_STORE_DATA_DIR = userDataDir;
  console.log(`[Electron] Launching FastAPI backend: ${backendExecutable}`);

  try {
    backendLaunchError = null;
    pythonProcess = spawn(backendExecutable, backendArgs, {
      cwd: app.isPackaged ? userDataDir : rootDir,
      windowsHide: true,
      env: backendEnv,
    });
    startedBackendHere = true;

    pythonProcess.stdout.on('data', (data) => {
      console.log(`[Backend]: ${data}`.trim());
    });

    pythonProcess.stderr.on('data', (data) => {
      console.error(`[Backend Err]: ${data}`.trim());
    });

    pythonProcess.on('close', (code) => {
      console.log(`[Electron] Backend process exited with code ${code}`);
      pythonProcess = null;
    });
    pythonProcess.on('error', (err) => {
      backendLaunchError = err;
      console.error('[Electron] Backend process failed to start:', err);
    });
  } catch (err) {
    console.error('[Electron] Failed to start backend process:', err);
    throw new Error(`Could not launch the local backend: ${err.message}`);
  }

  const ready = await waitForBackend(60000);
  if (!ready) {
    stopBackendServer();
    if (backendLaunchError) {
      throw new Error(`Could not launch the local backend: ${backendLaunchError.message}`);
    }
    throw new Error('The local backend did not become ready within 60 seconds.');
  }
  return true;
}

function stopBackendServer() {
  if (pythonProcess && startedBackendHere) {
    console.log('[Electron] Terminating Python backend...');
    const pid = pythonProcess.pid;
    try {
      if (pid) pythonProcess.kill();
    } catch (err) {
      console.error('[Electron] Error stopping backend:', err);
    }
    pythonProcess = null;
    startedBackendHere = false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    title: 'Medical Store ERP',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  // Clean popup windows for thermal receipts, A4 Tax Invoices, etc.
  mainWindow.webContents.setWindowOpenHandler(() => ({
    action: 'allow',
    overrideBrowserWindowOptions: {
      autoHideMenuBar: true,
      backgroundColor: '#ffffff',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    },
  }));

  if (USE_DEV_SERVER) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      console.log('[Electron] Retrying Vite dev server in 2s...');
      setTimeout(() => mainWindow?.loadURL('http://localhost:5173'), 2000);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('before-quit', () => {
  stopBackendServer();
});

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return;

  ipcMain.handle('show-notification', (_event, { title, body }) => {
    try {
      if (Notification.isSupported()) {
        const note = new Notification({
          title: title || 'Low Stock Alert',
          body: body || '',
          urgency: 'critical',
        });
        note.on('click', () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.focus();
          }
        });
        note.show();
        return true;
      }
    } catch (err) {
      console.error('[Electron] Notification error:', err);
    }
    return false;
  });

  try {
    if (!(await checkBackendAlive())) {
      await preparePackagedDatabase(app.getPath('userData'));
    }
    await ensureBackendRunning();
  } catch (err) {
    dialog.showErrorBox(
      'Medical Store backend failed to start',
      `${err.message}\n\nCheck that the application is installed correctly, then try again.`
    );
    app.quit();
    return;
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopBackendServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
