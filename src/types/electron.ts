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

export interface ElectronAPI {
  getAppVersion: () => Promise<string>;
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
