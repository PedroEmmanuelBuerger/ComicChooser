import axios, { AxiosError } from "axios";
import { ipcMain } from "electron";
import { appendLog } from "./logger";

const DEFAULT_BASE_URL = "https://www.comics.org/api";
const DEFAULT_TIMEOUT_MS = 15_000;

export interface GcdProxyRequest {
  requestId: string;
  method: string;
  path: string;
  params?: Record<string, string | number | boolean | null | undefined>;
  timeoutMs?: number;
  baseURL?: string;
}

export type GcdProxyResult =
  | {
      ok: true;
      status: number;
      statusText: string;
      headers: Record<string, string>;
      data: unknown;
    }
  | {
      ok: false;
      message: string;
      code?: string;
      statusCode?: number;
      data?: unknown;
      canceled?: boolean;
    };

const controllers = new Map<string, AbortController>();

function resolveBaseUrl(configured?: string): string {
  if (configured && configured.trim().length > 0) {
    return configured.trim().replace(/\/$/, "");
  }

  const fromEnv = process.env.VITE_GCD_BASE_URL;

  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.trim().replace(/\/$/, "");
  }

  return DEFAULT_BASE_URL;
}

function toHeaderRecord(
  headers: unknown,
): Record<string, string> {
  if (!headers || typeof headers !== "object") {
    return {};
  }

  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string") {
      result[key] = value;
    }
  }

  return result;
}

async function handleGcdRequest(
  input: GcdProxyRequest,
): Promise<GcdProxyResult> {
  const controller = new AbortController();
  controllers.set(input.requestId, controller);

  const baseURL = resolveBaseUrl(input.baseURL);
  const method = (input.method || "GET").toUpperCase();
  const timeout = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  appendLog({
    level: "info",
    scope: "gcd-proxy",
    message: "Request",
    details: {
      requestId: input.requestId,
      method,
      baseURL,
      path: input.path,
      params: input.params ?? null,
    },
  });

  try {
    const response = await axios.request({
      baseURL,
      url: input.path,
      method,
      ...(input.params ? { params: input.params } : {}),
      timeout,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "ComicChooser/0.1 (desktop; local)",
      },
      validateStatus: () => true,
    });

    appendLog({
      level: response.status >= 400 ? "warn" : "info",
      scope: "gcd-proxy",
      message: "Response",
      details: {
        requestId: input.requestId,
        status: response.status,
        path: input.path,
      },
    });

    return {
      ok: true,
      status: response.status,
      statusText: response.statusText,
      headers: toHeaderRecord(response.headers),
      data: response.data,
    };
  } catch (error) {
    if (axios.isCancel(error) || controller.signal.aborted) {
      appendLog({
        level: "warn",
        scope: "gcd-proxy",
        message: "Request canceled",
        details: { requestId: input.requestId, path: input.path },
      });

      return {
        ok: false,
        message: "canceled",
        code: "ERR_CANCELED",
        canceled: true,
      };
    }

    if (error instanceof AxiosError) {
      appendLog({
        level: "error",
        scope: "gcd-proxy",
        message: "Request failed",
        details: {
          requestId: input.requestId,
          path: input.path,
          message: error.message,
          code: error.code ?? null,
          status: error.response?.status ?? null,
        },
      });

      return {
        ok: false,
        message: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.response?.status !== undefined
          ? { statusCode: error.response.status }
          : {}),
        ...(error.response?.data !== undefined
          ? { data: error.response.data }
          : {}),
      };
    }

    const message = error instanceof Error ? error.message : String(error);
    appendLog({
      level: "error",
      scope: "gcd-proxy",
      message: "Request failed",
      details: { requestId: input.requestId, path: input.path, message },
    });

    return {
      ok: false,
      message,
      code: "NETWORK_ERROR",
    };
  } finally {
    controllers.delete(input.requestId);
  }
}

export function registerGcdProxyIpc(): void {
  ipcMain.handle(
    "gcd:request",
    async (_event, raw: unknown): Promise<GcdProxyResult> => {
      if (
        typeof raw !== "object" ||
        raw === null ||
        !("requestId" in raw) ||
        !("path" in raw) ||
        !("method" in raw) ||
        typeof raw.requestId !== "string" ||
        typeof raw.path !== "string" ||
        typeof raw.method !== "string"
      ) {
        return {
          ok: false,
          message: "Invalid GCD proxy request.",
          code: "INVALID_REQUEST",
        };
      }

      const input: GcdProxyRequest = {
        requestId: raw.requestId,
        path: raw.path,
        method: raw.method,
        ...("params" in raw &&
        raw.params &&
        typeof raw.params === "object"
          ? {
              params: raw.params as Record<
                string,
                string | number | boolean | null | undefined
              >,
            }
          : {}),
        ...("timeoutMs" in raw && typeof raw.timeoutMs === "number"
          ? { timeoutMs: raw.timeoutMs }
          : {}),
        ...("baseURL" in raw && typeof raw.baseURL === "string"
          ? { baseURL: raw.baseURL }
          : {}),
      };

      return handleGcdRequest(input);
    },
  );

  ipcMain.handle("gcd:cancel", (_event, requestId: string) => {
    if (typeof requestId !== "string" || requestId.length === 0) {
      return false;
    }

    const controller = controllers.get(requestId);

    if (!controller) {
      return false;
    }

    controller.abort();
    controllers.delete(requestId);
    return true;
  });
}
