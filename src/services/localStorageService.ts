export const LocalStorageService = {
  getItem(key: string): string | null {
    if (typeof localStorage === "undefined") {
      return null;
    }

    return localStorage.getItem(key);
  },

  setItem(key: string, value: string): void {
    if (typeof localStorage === "undefined") {
      return;
    }

    localStorage.setItem(key, value);
  },

  removeItem(key: string): void {
    if (typeof localStorage === "undefined") {
      return;
    }

    localStorage.removeItem(key);
  },

  hasElectronBridge(): boolean {
    return typeof window !== "undefined" && Boolean(window.electronAPI);
  },
};
