export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntryInput {
  level: LogLevel;
  scope: string;
  message: string;
  details?: unknown;
}

function hasElectronLogger(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.electronAPI?.appendLog) &&
    Boolean(window.electronAPI?.getLogPath)
  );
}

function writeConsole(entry: LogEntryInput): void {
  const prefix = `[${entry.scope}] ${entry.message}`;
  const details =
    entry.details === undefined
      ? ""
      : typeof entry.details === "string"
        ? entry.details
        : JSON.stringify(entry.details);

  if (entry.level === "error") {
    console.error(prefix, details);
    return;
  }

  if (entry.level === "warn") {
    console.warn(prefix, details);
    return;
  }

  console.log(prefix, details);
}

export async function appendLog(entry: LogEntryInput): Promise<void> {
  writeConsole(entry);

  if (!hasElectronLogger() || !window.electronAPI) {
    return;
  }

  try {
    await window.electronAPI.appendLog(entry);
  } catch {
    return;
  }
}

export async function getLogPath(): Promise<string | null> {
  if (!hasElectronLogger() || !window.electronAPI) {
    return null;
  }

  try {
    return await window.electronAPI.getLogPath();
  } catch {
    return null;
  }
}

export function logDebug(
  scope: string,
  message: string,
  details?: unknown,
): void {
  void appendLog({
    level: "debug",
    scope,
    message,
    ...(details !== undefined ? { details } : {}),
  });
}

export function logInfo(
  scope: string,
  message: string,
  details?: unknown,
): void {
  void appendLog({
    level: "info",
    scope,
    message,
    ...(details !== undefined ? { details } : {}),
  });
}

export function logWarn(
  scope: string,
  message: string,
  details?: unknown,
): void {
  void appendLog({
    level: "warn",
    scope,
    message,
    ...(details !== undefined ? { details } : {}),
  });
}

export function logError(
  scope: string,
  message: string,
  details?: unknown,
): void {
  void appendLog({
    level: "error",
    scope,
    message,
    ...(details !== undefined ? { details } : {}),
  });
}

export const LoggerService = {
  appendLog,
  getLogPath,
  logDebug,
  logInfo,
  logWarn,
  logError,
};
