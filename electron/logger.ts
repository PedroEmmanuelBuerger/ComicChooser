import { app, ipcMain } from "electron";
import fs from "node:fs";
import path from "node:path";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntryInput {
  level: LogLevel;
  scope: string;
  message: string;
  details?: unknown;
}

const MAX_LOG_BYTES = 2_000_000;
let logFilePath: string | null = null;
let initialized = false;

function serializeDetails(details: unknown): string {
  if (details === undefined) {
    return "";
  }

  try {
    return ` ${JSON.stringify(details)}`;
  } catch {
    if (typeof details === "string") {
      return ` ${details}`;
    }

    if (typeof details === "number" || typeof details === "boolean") {
      return ` ${String(details)}`;
    }

    return " [unserializable]";
  }
}

function resolveLogFilePath(): string {
  if (logFilePath) {
    return logFilePath;
  }

  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const directory = isDev
    ? path.join(process.cwd(), "logs")
    : path.join(app.getPath("userData"), "logs");

  fs.mkdirSync(directory, { recursive: true });
  logFilePath = path.join(directory, "comicchooser.log");
  return logFilePath;
}

function rotateIfNeeded(filePath: string): void {
  try {
    if (!fs.existsSync(filePath)) {
      return;
    }

    const stats = fs.statSync(filePath);

    if (stats.size < MAX_LOG_BYTES) {
      return;
    }

    const backupPath = `${filePath}.1`;

    if (fs.existsSync(backupPath)) {
      fs.unlinkSync(backupPath);
    }

    fs.renameSync(filePath, backupPath);
  } catch {
    return;
  }
}

function writeLine(line: string): void {
  const filePath = resolveLogFilePath();
  rotateIfNeeded(filePath);
  fs.appendFileSync(filePath, `${line}\n`, "utf8");
}

export function getLogFilePath(): string {
  return resolveLogFilePath();
}

export function appendLog(entry: LogEntryInput): void {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${entry.level.toUpperCase()}] [${entry.scope}] ${entry.message}${serializeDetails(entry.details)}`;

  writeLine(line);

  if (entry.level === "error") {
    console.error(line);
    return;
  }

  if (entry.level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

export function initLogger(): string {
  if (initialized) {
    return getLogFilePath();
  }

  const filePath = resolveLogFilePath();
  initialized = true;

  appendLog({
    level: "info",
    scope: "logger",
    message: "Logger iniciado",
    details: {
      filePath,
      pid: process.pid,
      platform: process.platform,
      electron: process.versions.electron,
      node: process.versions.node,
      cwd: process.cwd(),
      viteDevServerUrl: process.env.VITE_DEV_SERVER_URL ?? null,
    },
  });

  return filePath;
}

function isLogLevel(value: string): value is LogLevel {
  return (
    value === "debug" ||
    value === "info" ||
    value === "warn" ||
    value === "error"
  );
}

export function registerLoggerIpc(): void {
  ipcMain.handle("logs:get-path", () => getLogFilePath());
  ipcMain.handle("logs:append", (_event, raw: unknown) => {
    if (
      typeof raw !== "object" ||
      raw === null ||
      !("level" in raw) ||
      !("scope" in raw) ||
      !("message" in raw) ||
      typeof raw.level !== "string" ||
      !isLogLevel(raw.level) ||
      typeof raw.scope !== "string" ||
      typeof raw.message !== "string"
    ) {
      return getLogFilePath();
    }

    appendLog({
      level: raw.level,
      scope: raw.scope,
      message: raw.message,
      ...("details" in raw && raw.details !== undefined
        ? { details: raw.details }
        : {}),
    });

    return getLogFilePath();
  });
}
