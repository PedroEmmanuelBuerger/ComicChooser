import type { BacklogComic, ReadingStatus } from "@/types/backlog";
import type { Comic, ComicRating } from "@/types/comic";
import type { HistoryItem } from "@/types/history";
import type { LibraryItem, LibraryStatus, UserRating } from "@/types/library";
import type {
  CreateProfileInput,
  UpdateProfileInput,
  UserProfile,
} from "@/types/profile";
import type { ComicInteraction, UserPreferences } from "@/types/preferences";
import type { AppSettings } from "@/types/settings";
import type {
  PersistedStatsSnapshot,
  UnlockedAchievement,
} from "@/types/stats";

export interface UpsertLibraryResult {
  items: LibraryItem[];
  added: boolean;
}

export interface UpsertBacklogResult {
  items: BacklogComic[];
  added: boolean;
  item: BacklogComic;
}

export interface LogEntryInput {
  level: "debug" | "info" | "warn" | "error";
  scope: string;
  message: string;
  details?: unknown;
}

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

export interface ElectronAPI {
  getAppVersion: () => Promise<string>;
  getLogPath: () => Promise<string>;
  appendLog: (entry: LogEntryInput) => Promise<string>;
  gcdRequest: (input: GcdProxyRequest) => Promise<GcdProxyResult>;
  cancelGcdRequest: (requestId: string) => Promise<boolean>;
  getRecommendationHistory: () => Promise<HistoryItem[]>;
  addRecommendationToHistory: (item: HistoryItem) => Promise<HistoryItem[]>;
  getLibraryItems: () => Promise<LibraryItem[]>;
  upsertLibraryItem: (item: LibraryItem) => Promise<UpsertLibraryResult>;
  updateLibraryStatus: (payload: {
    comicId: string;
    status: LibraryStatus;
  }) => Promise<LibraryItem[]>;
  updateLibraryRating: (payload: {
    comicId: string;
    userRating: UserRating | null;
  }) => Promise<LibraryItem[]>;
  removeLibraryItem: (comicId: string) => Promise<LibraryItem[]>;
  getBacklogItems: () => Promise<BacklogComic[]>;
  upsertBacklogItem: (input: {
    comic: Comic;
    status: ReadingStatus;
  }) => Promise<UpsertBacklogResult>;
  updateBacklogStatus: (payload: {
    comicId: string;
    status: ReadingStatus;
  }) => Promise<BacklogComic[]>;
  removeBacklogItem: (comicId: string) => Promise<BacklogComic[]>;
  getComicRatings: () => Promise<ComicRating[]>;
  saveComicRatings: (items: ComicRating[]) => Promise<ComicRating[]>;
  getAppSettings: () => Promise<AppSettings>;
  updateAppSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  getUserProfile: () => Promise<UserProfile | null>;
  saveUserProfile: (profile: UserProfile) => Promise<UserProfile>;
  updateUserProfile: (partial: UpdateProfileInput) => Promise<UserProfile>;
  getUnlockedAchievements: () => Promise<UnlockedAchievement[]>;
  saveUnlockedAchievements: (
    items: UnlockedAchievement[],
  ) => Promise<UnlockedAchievement[]>;
  getStatsSnapshot: () => Promise<PersistedStatsSnapshot | null>;
  saveStatsSnapshot: (
    snapshot: PersistedStatsSnapshot,
  ) => Promise<PersistedStatsSnapshot>;
  getUserPreferences: () => Promise<UserPreferences>;
  saveUserPreferences: (
    preferences: UserPreferences,
  ) => Promise<UserPreferences>;
  getComicInteractions: () => Promise<ComicInteraction[]>;
  saveComicInteractions: (
    items: ComicInteraction[],
  ) => Promise<ComicInteraction[]>;
  clearAllData: () => Promise<void>;
}

export type { CreateProfileInput };
