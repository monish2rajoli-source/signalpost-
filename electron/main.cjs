const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const { spawn } = require('node:child_process');

const HOSTED_APP_URL =
  'https://ais-pre-oxmephto55v7zuyhbarvwc-86077782848.asia-southeast1.run.app/?tab=bot';
const USE_LOCAL_SERVER = process.env.SIGNALPOST_LOCAL === '1';
const PORT = Number(process.env.PORT || 3000);
const APP_URL =
  process.env.SIGNALPOST_URL ||
  (USE_LOCAL_SERVER ? `http://localhost:${PORT}/?tab=bot` : HOSTED_APP_URL);

const ALLOWED_AUTH_HOSTS = new Set([
  'accounts.google.com',
  'gen-lang-client-0351412564.firebaseapp.com',
  'ais-pre-oxmephto55v7zuyhbarvwc-86077782848.asia-southeast1.run.app',
  'ais-dev-oxmephto55v7zuyhbarvwc-86077782848.asia-southeast1.run.app',
]);

let serverProc = null;

function startLocalServerIfNeeded() {
  if (!USE_LOCAL_SERVER) return;
  const serverEntry = path.resolve(__dirname, '..', 'server.ts');
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  serverProc = spawn(npxCmd, ['tsx', serverEntry], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT) },
    stdio: 'inherit',
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 640,
    backgroundColor: '#070B18',
    title: 'SignalPost AI Bot',
    icon: path.resolve(__dirname, '..', 'public', 'pwa-512x512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Allow Google OAuth / Firebase sign-in popups inside hardened child windows;
  // open all other external HTTPS links safely in the OS default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && ALLOWED_AUTH_HOSTS.has(parsed.hostname)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
            },
          },
        };
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  const loadWithRetry = (attempts = 15) => {
    win.loadURL(APP_URL).catch(() => {
      if (attempts > 0) {
        setTimeout(() => loadWithRetry(attempts - 1), 600);
      }
    });
  };

  loadWithRetry();
}

app.whenReady().then(() => {
  startLocalServerIfNeeded();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverProc) {
    serverProc.kill();
    serverProc = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
