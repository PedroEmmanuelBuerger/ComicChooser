import { contextBridge, ipcRenderer } from "electron";
import type {
  BacklogComic,
  Comic,
  ComicInteraction,
  ComicRating,
  HistoryItem,
  LibraryItem,
  LibraryStatus,
  PersistedStatsSnapshot,
  ReadingStatus,
  UnlockedAchievement,
  UserPreferences,
  UserProfile,
  UserRating,
} from "./storage";

interface AppSettings {
  excludeReadComics: boolean;
  considerPreferences: boolean;
}

contextBridge.exposeInMainWorld("electronAPI", {
  getAppVersion: (): Promise<string> => ipcRenderer.invoke("app:get-version"),
  getLogPath: (): Promise<string> => ipcRenderer.invoke("logs:get-path"),
  appendLog: (entry: {
    level: "debug" | "info" | "warn" | "error";
    scope: string;
    message: string;
    details?: unknown;
  }): Promise<string> => ipcRenderer.invoke("logs:append", entry),
  gcdRequest: (input: {
    requestId: string;
    method: string;
    path: string;
    params?: Record<string, string | number | boolean | null | undefined>;
    timeoutMs?: number;
    baseURL?: string;
  }): Promise<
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
      }
  > => ipcRenderer.invoke("gcd:request", input),
  cancelGcdRequest: (requestId: string): Promise<boolean> =>
    ipcRenderer.invoke("gcd:cancel", requestId),
  getRecommendationHistory: (): Promise<HistoryItem[]> =>
    ipcRenderer.invoke("storage:get-history"),
  addRecommendationToHistory: (item: HistoryItem): Promise<HistoryItem[]> =>
    ipcRenderer.invoke("storage:add-history", item),
  getLibraryItems: (): Promise<LibraryItem[]> =>
    ipcRenderer.invoke("storage:get-library"),
  upsertLibraryItem: (
    item: LibraryItem,
  ): Promise<{ items: LibraryItem[]; added: boolean }> =>
    ipcRenderer.invoke("storage:upsert-library", item),
  updateLibraryStatus: (payload: {
    comicId: string;
    status: LibraryStatus;
  }): Promise<LibraryItem[]> =>
    ipcRenderer.invoke("storage:update-library-status", payload),
  updateLibraryRating: (payload: {
    comicId: string;
    userRating: UserRating | null;
  }): Promise<LibraryItem[]> =>
    ipcRenderer.invoke("storage:update-library-rating", payload),
  removeLibraryItem: (comicId: string): Promise<LibraryItem[]> =>
    ipcRenderer.invoke("storage:remove-library", comicId),
  getBacklogItems: (): Promise<BacklogComic[]> =>
    ipcRenderer.invoke("storage:get-backlog"),
  upsertBacklogItem: (input: {
    comic: Comic;
    status: ReadingStatus;
  }): Promise<{ items: BacklogComic[]; added: boolean; item: BacklogComic }> =>
    ipcRenderer.invoke("storage:upsert-backlog", input),
  updateBacklogStatus: (payload: {
    comicId: string;
    status: ReadingStatus;
  }): Promise<BacklogComic[]> =>
    ipcRenderer.invoke("storage:update-backlog-status", payload),
  removeBacklogItem: (comicId: string): Promise<BacklogComic[]> =>
    ipcRenderer.invoke("storage:remove-backlog", comicId),
  getComicRatings: (): Promise<ComicRating[]> =>
    ipcRenderer.invoke("storage:get-ratings"),
  saveComicRatings: (items: ComicRating[]): Promise<ComicRating[]> =>
    ipcRenderer.invoke("storage:save-ratings", items),
  getAppSettings: (): Promise<AppSettings> =>
    ipcRenderer.invoke("storage:get-settings"),
  updateAppSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke("storage:update-settings", partial),
  getUserProfile: (): Promise<UserProfile | null> =>
    ipcRenderer.invoke("storage:get-profile"),
  saveUserProfile: (profile: UserProfile): Promise<UserProfile> =>
    ipcRenderer.invoke("storage:save-profile", profile),
  updateUserProfile: (partial: {
    name?: string;
    bio?: string | null;
    avatar?: string | null;
  }): Promise<UserProfile> =>
    ipcRenderer.invoke("storage:update-profile", partial),
  getUnlockedAchievements: (): Promise<UnlockedAchievement[]> =>
    ipcRenderer.invoke("storage:get-achievements"),
  saveUnlockedAchievements: (
    items: UnlockedAchievement[],
  ): Promise<UnlockedAchievement[]> =>
    ipcRenderer.invoke("storage:save-achievements", items),
  getStatsSnapshot: (): Promise<PersistedStatsSnapshot | null> =>
    ipcRenderer.invoke("storage:get-stats-snapshot"),
  saveStatsSnapshot: (
    snapshot: PersistedStatsSnapshot,
  ): Promise<PersistedStatsSnapshot> =>
    ipcRenderer.invoke("storage:save-stats-snapshot", snapshot),
  getUserPreferences: (): Promise<UserPreferences> =>
    ipcRenderer.invoke("storage:get-preferences"),
  saveUserPreferences: (
    preferences: UserPreferences,
  ): Promise<UserPreferences> =>
    ipcRenderer.invoke("storage:save-preferences", preferences),
  getComicInteractions: (): Promise<ComicInteraction[]> =>
    ipcRenderer.invoke("storage:get-interactions"),
  saveComicInteractions: (
    items: ComicInteraction[],
  ): Promise<ComicInteraction[]> =>
    ipcRenderer.invoke("storage:save-interactions", items),
  clearAllData: (): Promise<void> => ipcRenderer.invoke("storage:clear-all"),
});
