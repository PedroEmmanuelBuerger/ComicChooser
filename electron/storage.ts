import Store from "electron-store";
import { ipcMain } from "electron";

export type ComicTypeId = "hq" | "graphic-novel" | "manga";

export type PublisherId =
  | "marvel"
  | "dc"
  | "image"
  | "dark-horse"
  | "boom"
  | "idw"
  | "dynamite"
  | "archie"
  | "vertigo"
  | "all"
  | "search";

export type ComicPublisherId = Exclude<PublisherId, "search">;

export type LibraryStatus =
  | "wishlist"
  | "reading"
  | "completed"
  | "rejected"
  | "abandoned";

export type UserRating = number;

export interface Comic {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  releaseYear?: number;
  pageCount?: number;
  communityRating?: number;
}

export interface HistoryItem {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  publisher: string;
  publisherId: ComicPublisherId;
  type: ComicTypeId;
  genre: string;
  rating?: number;
  recommendedAt: string;
}

export interface LibraryItem {
  comic: Comic;
  status: LibraryStatus;
  userRating: UserRating | null;
  favorite: boolean;
  addedAt: string;
  updatedAt: string;
}

export type ReadingStatus =
  | "wishlist"
  | "reading"
  | "completed"
  | "abandoned";

export interface BacklogComic {
  comic: Comic;
  status: ReadingStatus;
  addedAt: string;
  updatedAt: string;
}

export interface ComicRating {
  comicId: string;
  rating: UserRating;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  createdAt: string;
  updatedAt: string;
}

interface AppSettings {
  excludeReadComics: boolean;
  considerPreferences: boolean;
}

type LegacyAppSettings = Partial<AppSettings> & {
  excludeCompleted?: boolean;
};

export interface UserPreferences {
  favoriteGenres: string[];
  dislikedGenres: string[];
  favoritePublishers: string[];
  preferredComicTypes?: ComicTypeId[];
}

export interface ComicInteraction {
  comicId: string;
  type?: ComicTypeId;
  action: "LIBRARY" | "RATED" | "DISLIKED" | "FAVORITED";
  date: string;
  rating?: number;
}

export interface UserProfile {
  id: string;
  name: string;
  bio?: string;
  avatar?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

export interface PersistedStatsSnapshot {
  computedAt: string;
  totalRecommendations: number;
  totalLibrary: number;
  completedComics: number;
  averageRating: number | null;
  ratedCount: number;
  favoritePublisher: string | null;
  favoriteGenre: string | null;
  globalScore: number | null;
  favoriteComics: number;
  coldStartMode: "explore" | "bootstrapping" | "personalized";
}

interface StoreSchema {
  recommendationHistory: HistoryItem[];
  libraryItems: LibraryItem[];
  backlogItems: BacklogComic[];
  comicRatings: ComicRating[];
  settings: AppSettings;
  userProfile: UserProfile | null;
  unlockedAchievements: UnlockedAchievement[];
  statsSnapshot: PersistedStatsSnapshot | null;
  userPreferences: UserPreferences;
  comicInteractions: ComicInteraction[];
}

const MAX_HISTORY_ITEMS = 500;

const DEFAULT_SETTINGS: AppSettings = {
  excludeReadComics: true,
  considerPreferences: false,
};

function mergeSettings(partial: LegacyAppSettings | null | undefined): AppSettings {
  const source = partial ?? {};

  return {
    excludeReadComics:
      source.excludeReadComics ??
      source.excludeCompleted ??
      DEFAULT_SETTINGS.excludeReadComics,
    considerPreferences:
      source.considerPreferences ?? DEFAULT_SETTINGS.considerPreferences,
  };
}

const DEFAULT_USER_PREFERENCES: UserPreferences = {
  favoriteGenres: [],
  dislikedGenres: [],
  favoritePublishers: [],
  preferredComicTypes: [],
};

const store = new Store<StoreSchema>({
  name: "comicchooser-data",
  defaults: {
    recommendationHistory: [],
    libraryItems: [],
    backlogItems: [],
    comicRatings: [],
    settings: DEFAULT_SETTINGS,
    userProfile: null,
    unlockedAchievements: [],
    statsSnapshot: null,
    userPreferences: DEFAULT_USER_PREFERENCES,
    comicInteractions: [],
  },
});

function getHistory(): HistoryItem[] {
  return store.get("recommendationHistory");
}

function setHistory(items: HistoryItem[]): HistoryItem[] {
  store.set("recommendationHistory", items);
  return items;
}

function normalizeLibraryStatus(status: LibraryStatus): LibraryStatus {
  if (status === "abandoned") {
    return "rejected";
  }

  return status;
}

function normalizeLibraryItem(item: LibraryItem): LibraryItem {
  return {
    ...item,
    status: normalizeLibraryStatus(item.status),
  };
}

function getLibrary(): LibraryItem[] {
  return store.get("libraryItems").map(normalizeLibraryItem);
}

function setLibrary(items: LibraryItem[]): LibraryItem[] {
  const normalized = items.map(normalizeLibraryItem);
  store.set("libraryItems", normalized);
  return normalized;
}

function addHistoryItem(item: HistoryItem): HistoryItem[] {
  const current = getHistory();
  const latest = current[0];

  if (
    latest &&
    latest.id === item.id &&
    latest.type === item.type &&
    Date.now() - new Date(latest.recommendedAt).getTime() < 2500
  ) {
    return current;
  }

  const next = [item, ...current].slice(0, MAX_HISTORY_ITEMS);
  return setHistory(next);
}

function upsertLibraryItem(item: LibraryItem): {
  items: LibraryItem[];
  added: boolean;
} {
  const current = getLibrary();
  const index = current.findIndex(
    (entry) => entry.comic.id === item.comic.id,
  );

  if (index >= 0) {
    const next = [...current];
    next[index] = item;
    return { items: setLibrary(next), added: false };
  }

  return { items: setLibrary([item, ...current]), added: true };
}

function updateLibraryStatus(
  comicId: string,
  status: LibraryStatus,
): LibraryItem[] {
  const items = getLibrary().map((item) => {
    if (item.comic.id === comicId) {
      return {
        ...item,
        status,
        updatedAt: new Date().toISOString(),
      };
    }

    return item;
  });

  return setLibrary(items);
}

function updateLibraryRating(
  comicId: string,
  userRating: UserRating | null,
): LibraryItem[] {
  const items = getLibrary().map((item) => {
    if (item.comic.id === comicId) {
      return {
        ...item,
        userRating,
        updatedAt: new Date().toISOString(),
      };
    }

    return item;
  });

  const next = setLibrary(items);
  const rated = next.find((item) => item.comic.id === comicId);

  if (rated && userRating !== null) {
    upsertRatingFromLibraryItem(rated, userRating);
  } else if (userRating === null) {
    saveRatings(getRatings().filter((item) => item.comicId !== comicId));
  }

  return next;
}

function removeLibraryItem(comicId: string): LibraryItem[] {
  return setLibrary(getLibrary().filter((item) => item.comic.id !== comicId));
}

function isReadingStatus(value: string): value is ReadingStatus {
  return (
    value === "wishlist" ||
    value === "reading" ||
    value === "completed" ||
    value === "abandoned"
  );
}

function normalizeBacklogComic(raw: Partial<BacklogComic>): BacklogComic | null {
  if (!raw.comic || typeof raw.comic.id !== "string" || raw.comic.id.length === 0) {
    return null;
  }

  if (!raw.status || !isReadingStatus(raw.status)) {
    return null;
  }

  const now = new Date().toISOString();

  return {
    comic: raw.comic,
    status: raw.status,
    addedAt:
      typeof raw.addedAt === "string" && raw.addedAt.length > 0
        ? raw.addedAt
        : now,
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length > 0
        ? raw.updatedAt
        : now,
  };
}

function getBacklog(): BacklogComic[] {
  return store
    .get("backlogItems")
    .map((item) => normalizeBacklogComic(item))
    .filter((item): item is BacklogComic => item !== null);
}

function setBacklog(items: BacklogComic[]): BacklogComic[] {
  const normalized = items
    .map((item) => normalizeBacklogComic(item))
    .filter((item): item is BacklogComic => item !== null);
  store.set("backlogItems", normalized);
  return normalized;
}

function syncLibraryFromBacklog(item: BacklogComic): void {
  if (item.status !== "completed" && item.status !== "abandoned") {
    return;
  }

  const libraryStatus: LibraryStatus =
    item.status === "completed" ? "completed" : "rejected";
  const current = getLibrary();
  const existing = current.find((entry) => entry.comic.id === item.comic.id);
  const now = new Date().toISOString();

  upsertLibraryItem({
    comic: item.comic,
    status: libraryStatus,
    userRating: existing?.userRating ?? null,
    favorite: existing?.favorite ?? false,
    addedAt: existing?.addedAt ?? item.addedAt,
    updatedAt: now,
  });
}

function upsertBacklogItem(input: {
  comic: Comic;
  status: ReadingStatus;
}): { items: BacklogComic[]; added: boolean; item: BacklogComic } {
  const current = getBacklog();
  const now = new Date().toISOString();
  const index = current.findIndex((entry) => entry.comic.id === input.comic.id);

  let item: BacklogComic;
  let items: BacklogComic[];
  let added = false;

  if (index >= 0) {
    const previous = current[index];
    item = {
      comic: input.comic,
      status: input.status,
      addedAt: previous?.addedAt ?? now,
      updatedAt: now,
    };
    items = [...current];
    items[index] = item;
  } else {
    item = {
      comic: input.comic,
      status: input.status,
      addedAt: now,
      updatedAt: now,
    };
    items = [item, ...current];
    added = true;
  }

  const next = setBacklog(items);
  syncLibraryFromBacklog(item);
  const saved = next.find((entry) => entry.comic.id === item.comic.id) ?? item;
  return { items: next, added, item: saved };
}

function updateBacklogItemStatus(
  comicId: string,
  status: ReadingStatus,
): BacklogComic[] {
  const now = new Date().toISOString();
  const next = getBacklog().map((item) => {
    if (item.comic.id !== comicId) {
      return item;
    }

    return {
      ...item,
      status,
      updatedAt: now,
    };
  });

  const saved = setBacklog(next);
  const updated = saved.find((item) => item.comic.id === comicId);

  if (updated) {
    syncLibraryFromBacklog(updated);
  }

  return saved;
}

function removeBacklogItem(comicId: string): BacklogComic[] {
  return setBacklog(getBacklog().filter((item) => item.comic.id !== comicId));
}

function normalizeComicRating(raw: Partial<ComicRating>): ComicRating {
  const now = new Date().toISOString();

  return {
    comicId: typeof raw.comicId === "string" ? raw.comicId : "",
    rating: typeof raw.rating === "number" ? raw.rating : 0.5,
    publisher:
      typeof raw.publisher === "string" && raw.publisher.trim().length > 0
        ? raw.publisher.trim()
        : "Desconhecida",
    publisherId:
      raw.publisherId === "marvel" ||
      raw.publisherId === "dc" ||
      raw.publisherId === "image" ||
      raw.publisherId === "dark-horse" ||
      raw.publisherId === "boom" ||
      raw.publisherId === "idw" ||
      raw.publisherId === "dynamite" ||
      raw.publisherId === "archie" ||
      raw.publisherId === "vertigo" ||
      raw.publisherId === "all"
        ? raw.publisherId
        : "all",
    genres: Array.isArray(raw.genres)
      ? raw.genres.filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0,
        )
      : [],
    type:
      raw.type === "hq" || raw.type === "graphic-novel" || raw.type === "manga"
        ? raw.type
        : "hq",
    createdAt:
      typeof raw.createdAt === "string" && raw.createdAt.length > 0
        ? raw.createdAt
        : now,
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length > 0
        ? raw.updatedAt
        : now,
  };
}

function getRatings(): ComicRating[] {
  return store.get("comicRatings").map(normalizeComicRating);
}

function saveRatings(items: ComicRating[]): ComicRating[] {
  const normalized = items.map(normalizeComicRating);
  store.set("comicRatings", normalized);
  return normalized;
}

function upsertRatingFromLibraryItem(
  item: LibraryItem,
  userRating: UserRating,
): void {
  const current = getRatings();
  const now = new Date().toISOString();
  const existing = current.find((entry) => entry.comicId === item.comic.id);
  const nextItem = normalizeComicRating({
    comicId: item.comic.id,
    rating: userRating,
    publisher: item.comic.publisher,
    publisherId: item.comic.publisherId,
    genres: item.comic.genres,
    type: item.comic.type,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });

  saveRatings([
    nextItem,
    ...current.filter((entry) => entry.comicId !== item.comic.id),
  ]);
}

function getSettings(): AppSettings {
  return mergeSettings(store.get("settings"));
}

function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const next = mergeSettings({
    ...getSettings(),
    ...partial,
  });
  store.set("settings", next);
  return next;
}

function normalizeProfile(profile: UserProfile): UserProfile {
  const next: UserProfile = {
    id: profile.id,
    name: profile.name.trim(),
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };

  if (profile.bio && profile.bio.trim().length > 0) {
    next.bio = profile.bio.trim();
  }

  if (profile.avatar && profile.avatar.trim().length > 0) {
    next.avatar = profile.avatar;
  }

  return next;
}

function getUserProfile(): UserProfile | null {
  const profile = store.get("userProfile");
  return profile ? normalizeProfile(profile) : null;
}

function saveUserProfile(profile: UserProfile): UserProfile {
  const next = normalizeProfile(profile);
  store.set("userProfile", next);
  return next;
}

function updateUserProfile(partial: {
  name?: string;
  bio?: string | null;
  avatar?: string | null;
}): UserProfile {
  const current = getUserProfile();

  if (!current) {
    throw new Error("Profile not found");
  }

  const next: UserProfile = {
    ...current,
    updatedAt: new Date().toISOString(),
  };

  if (partial.name !== undefined) {
    next.name = partial.name.trim();
  }

  if (partial.bio === null) {
    delete next.bio;
  } else if (partial.bio !== undefined) {
    next.bio = partial.bio.trim();
  }

  if (partial.avatar === null) {
    delete next.avatar;
  } else if (partial.avatar !== undefined) {
    next.avatar = partial.avatar;
  }

  return saveUserProfile(next);
}

function getUnlockedAchievements(): UnlockedAchievement[] {
  return store.get("unlockedAchievements");
}

function saveUnlockedAchievements(
  items: UnlockedAchievement[],
): UnlockedAchievement[] {
  store.set("unlockedAchievements", items);
  return items;
}

function getStatsSnapshot(): PersistedStatsSnapshot | null {
  return store.get("statsSnapshot");
}

function saveStatsSnapshot(
  snapshot: PersistedStatsSnapshot,
): PersistedStatsSnapshot {
  store.set("statsSnapshot", snapshot);
  return snapshot;
}

function getUserPreferences(): UserPreferences {
  return {
    ...DEFAULT_USER_PREFERENCES,
    ...store.get("userPreferences"),
  };
}

function saveUserPreferences(preferences: UserPreferences): UserPreferences {
  const next = {
    ...DEFAULT_USER_PREFERENCES,
    ...preferences,
  };
  store.set("userPreferences", next);
  return next;
}

function getComicInteractions(): ComicInteraction[] {
  return store.get("comicInteractions");
}

function saveComicInteractions(items: ComicInteraction[]): ComicInteraction[] {
  store.set("comicInteractions", items.slice(0, 1000));
  return store.get("comicInteractions");
}

function clearAllData(): void {
  store.clear();
  store.set("recommendationHistory", []);
  store.set("libraryItems", []);
  store.set("backlogItems", []);
  store.set("comicRatings", []);
  store.set("settings", DEFAULT_SETTINGS);
  store.set("userProfile", null);
  store.set("unlockedAchievements", []);
  store.set("statsSnapshot", null);
  store.set("userPreferences", DEFAULT_USER_PREFERENCES);
  store.set("comicInteractions", []);
}

export function registerStorageIpc(): void {
  ipcMain.handle("storage:get-history", () => getHistory());
  ipcMain.handle("storage:add-history", (_event, item: HistoryItem) =>
    addHistoryItem(item),
  );
  ipcMain.handle("storage:get-library", () => getLibrary());
  ipcMain.handle("storage:upsert-library", (_event, item: LibraryItem) =>
    upsertLibraryItem(item),
  );
  ipcMain.handle(
    "storage:update-library-status",
    (_event, payload: { comicId: string; status: LibraryStatus }) =>
      updateLibraryStatus(payload.comicId, payload.status),
  );
  ipcMain.handle(
    "storage:update-library-rating",
    (_event, payload: { comicId: string; userRating: UserRating | null }) =>
      updateLibraryRating(payload.comicId, payload.userRating),
  );
  ipcMain.handle("storage:remove-library", (_event, comicId: string) =>
    removeLibraryItem(comicId),
  );
  ipcMain.handle("storage:get-backlog", () => getBacklog());
  ipcMain.handle(
    "storage:upsert-backlog",
    (_event, input: { comic: Comic; status: ReadingStatus }) =>
      upsertBacklogItem(input),
  );
  ipcMain.handle(
    "storage:update-backlog-status",
    (_event, payload: { comicId: string; status: ReadingStatus }) =>
      updateBacklogItemStatus(payload.comicId, payload.status),
  );
  ipcMain.handle("storage:remove-backlog", (_event, comicId: string) =>
    removeBacklogItem(comicId),
  );
  ipcMain.handle("storage:get-ratings", () => getRatings());
  ipcMain.handle("storage:save-ratings", (_event, items: ComicRating[]) =>
    saveRatings(items),
  );
  ipcMain.handle("storage:get-settings", () => getSettings());
  ipcMain.handle(
    "storage:update-settings",
    (_event, partial: Partial<AppSettings>) => updateSettings(partial),
  );
  ipcMain.handle("storage:get-profile", () => getUserProfile());
  ipcMain.handle("storage:save-profile", (_event, profile: UserProfile) =>
    saveUserProfile(profile),
  );
  ipcMain.handle(
    "storage:update-profile",
    (
      _event,
      partial: {
        name?: string;
        bio?: string | null;
        avatar?: string | null;
      },
    ) => updateUserProfile(partial),
  );
  ipcMain.handle("storage:get-achievements", () => getUnlockedAchievements());
  ipcMain.handle(
    "storage:save-achievements",
    (_event, items: UnlockedAchievement[]) => saveUnlockedAchievements(items),
  );
  ipcMain.handle("storage:get-stats-snapshot", () => getStatsSnapshot());
  ipcMain.handle(
    "storage:save-stats-snapshot",
    (_event, snapshot: PersistedStatsSnapshot) => saveStatsSnapshot(snapshot),
  );
  ipcMain.handle("storage:get-preferences", () => getUserPreferences());
  ipcMain.handle(
    "storage:save-preferences",
    (_event, preferences: UserPreferences) => saveUserPreferences(preferences),
  );
  ipcMain.handle("storage:get-interactions", () => getComicInteractions());
  ipcMain.handle(
    "storage:save-interactions",
    (_event, items: ComicInteraction[]) => saveComicInteractions(items),
  );
  ipcMain.handle("storage:clear-all", () => {
    clearAllData();
  });
}
