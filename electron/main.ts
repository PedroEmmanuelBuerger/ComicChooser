import { app, BrowserWindow, ipcMain, nativeImage } from "electron";
import path from "node:path";
import { registerGcdProxyIpc } from "./gcdProxy";
import { appendLog, getLogFilePath, initLogger, registerLoggerIpc } from "./logger";
import { registerStorageIpc } from "./storage";

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function resolveAppIcon(): string | undefined {
  const candidates = [
    path.join(__dirname, "icon.ico"),
    path.join(__dirname, "../build/icon.ico"),
    path.join(process.resourcesPath, "icon.ico"),
  ];

  for (const candidate of candidates) {
    const image = nativeImage.createFromPath(candidate);

    if (!image.isEmpty()) {
      return candidate;
    }
  }

  return undefined;
}

function createWindow(): BrowserWindow {
  const icon = resolveAppIcon();

  appendLog({
    level: "info",
    scope: "main",
    message: "Criando BrowserWindow",
    details: { isDev, icon: icon ?? null },
  });

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#0a0a0a",
    title: "ComicChooser",
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
    appendLog({
      level: "error",
      scope: "main",
      message: "Falha ao carregar a janela",
      details: { errorCode, errorDescription, validatedURL },
    });
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    appendLog({
      level: "error",
      scope: "main",
      message: "Renderer process encerrado",
      details,
    });
  });

  mainWindow.webContents.on("console-message", (event) => {
    const level =
      event.level === "error"
        ? "error"
        : event.level === "warning"
          ? "warn"
          : event.level === "info"
            ? "info"
            : "debug";

    appendLog({
      level,
      scope: "renderer-console",
      message: event.message,
      details: { line: event.lineNumber, sourceId: event.sourceId },
    });
  });

  mainWindow.on("closed", () => {
    appendLog({
      level: "info",
      scope: "main",
      message: "BrowserWindow fechada",
    });
  });

  mainWindow.once("ready-to-show", () => {
    appendLog({
      level: "info",
      scope: "main",
      message: "Janela pronta para exibir",
    });
    mainWindow.show();

    if (isDev) {
      mainWindow.webContents.openDevTools({ mode: "detach" });
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    const url = process.env.VITE_DEV_SERVER_URL;
    appendLog({
      level: "info",
      scope: "main",
      message: "Carregando URL de desenvolvimento",
      details: { url },
    });
    void mainWindow.loadURL(url);
  } else {
    const filePath = path.join(__dirname, "../dist/index.html");
    appendLog({
      level: "info",
      scope: "main",
      message: "Carregando build de produção",
      details: { filePath },
    });
    void mainWindow.loadFile(filePath);
  }

  return mainWindow;
}

process.on("uncaughtException", (error) => {
  appendLog({
    level: "error",
    scope: "main",
    message: "uncaughtException",
    details: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
  });
});

process.on("unhandledRejection", (reason) => {
  appendLog({
    level: "error",
    scope: "main",
    message: "unhandledRejection",
    details:
      reason instanceof Error
        ? {
            name: reason.name,
            message: reason.message,
            stack: reason.stack,
          }
        : { reason: String(reason) },
  });
});

void app
  .whenReady()
  .then(() => {
    const logPath = initLogger();

    if (process.platform === "win32") {
      app.setAppUserModelId("com.pedroemmanuelbuerger.comicchooser");
    }

    ipcMain.handle("app:get-version", () => app.getVersion());
    registerLoggerIpc();
    registerGcdProxyIpc();
    registerStorageIpc();

    appendLog({
      level: "info",
      scope: "main",
      message: "App pronto",
      details: {
        version: app.getVersion(),
        userData: app.getPath("userData"),
        logPath,
      },
    });

    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        appendLog({
          level: "info",
          scope: "main",
          message: "Activate sem janelas — recriando",
        });
        createWindow();
      }
    });
  })
  .catch((error: unknown) => {
    const details =
      error instanceof Error
        ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
          }
        : { error: String(error) };

    try {
      initLogger();
      appendLog({
        level: "error",
        scope: "main",
        message: "Falha no app.whenReady",
        details,
      });
    } catch {
      console.error("Falha no app.whenReady", details);
    }

    app.quit();
  });

app.on("window-all-closed", () => {
  appendLog({
    level: "info",
    scope: "main",
    message: "Todas as janelas foram fechadas",
    details: { platform: process.platform, logPath: getLogFilePath() },
  });

  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  appendLog({
    level: "info",
    scope: "main",
    message: "Aplicação encerrando",
    details: { logPath: getLogFilePath() },
  });
});
