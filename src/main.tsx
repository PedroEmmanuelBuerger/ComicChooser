import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { getLogPath, logError, logInfo } from "@/services/loggerService";
import "./styles/global.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

window.addEventListener("error", (event) => {
  logError("renderer", "window.error", {
    message: event.message,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
});

window.addEventListener("unhandledrejection", (event) => {
  logError("renderer", "unhandledrejection", {
    reason:
      event.reason instanceof Error
        ? {
            name: event.reason.name,
            message: event.reason.message,
            stack: event.reason.stack,
          }
        : String(event.reason),
  });
});

void getLogPath().then((logPath) => {
  logInfo("renderer", "UI iniciada", {
    logPath,
    href: window.location.href,
    userAgent: navigator.userAgent,
  });
});

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
