import { clearProfileLocalFallback } from "@/services/profileService";
import { clearRecommendationCache } from "@/services/recommendation/recommendationCacheService";

function hasElectronApi(): boolean {
  return typeof window !== "undefined" && Boolean(window.electronAPI);
}

export async function clearAllLocalData(): Promise<void> {
  if (hasElectronApi() && window.electronAPI) {
    await window.electronAPI.clearAllData();
  }

  clearProfileLocalFallback();
  clearRecommendationCache();

  try {
    if (typeof localStorage !== "undefined") {
      const keys = Object.keys(localStorage).filter((key) =>
        key.startsWith("comicchooser."),
      );

      for (const key of keys) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    return;
  }
}
