import { app, BrowserWindow, nativeTheme, session } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const devServerUrl = process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(devServerUrl);
let mainWindow = null;

function isAllowedNavigation(url) {
  if (!isDev) {
    return false;
  }

  return url.startsWith(devServerUrl);
}

function configureSession() {
  const currentSession = session.defaultSession;

  currentSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  currentSession.setPermissionCheckHandler(() => false);

  currentSession.webRequest.onBeforeRequest((details, callback) => {
    if (details.url.startsWith("devtools://")) {
      callback({ cancel: false });
      return;
    }

    if (details.url.startsWith("blob:") || details.url.startsWith("data:")) {
      callback({ cancel: false });
      return;
    }

    if (details.url.startsWith("file://")) {
      callback({ cancel: false });
      return;
    }

    if (isDev && details.url.startsWith(devServerUrl)) {
      callback({ cancel: false });
      return;
    }

    callback({ cancel: true });
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#080808",
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: isDev,
      safeDialogs: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => {
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, url) => {
    if (isAllowedNavigation(url)) {
      return;
    }

    event.preventDefault();
  });

  window.webContents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  if (devServerUrl) {
    window.loadURL(devServerUrl);
    window.webContents.openDevTools({ mode: "detach" });
  } else {
    window.loadFile(join(__dirname, "..", "dist", "index.html"));
  }

  window.on("unresponsive", () => {
    if (window.isDestroyed()) {
      return;
    }

    window.webContents.reload();
  });

  window.webContents.on("render-process-gone", (_event, details) => {
    if (details.reason === "clean-exit" || window.isDestroyed()) {
      return;
    }

    if (mainWindow === window) {
      mainWindow = null;
    }

    window.destroy();
    createWindow();
  });

  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  mainWindow = window;
}

app.whenReady().then(() => {
  nativeTheme.themeSource = "dark";
  configureSession();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
