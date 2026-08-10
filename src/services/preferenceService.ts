import {
  backlogToTasteSignals,
  getBacklogItems,
} from "@/services/backlog/backlogService";
import {
  RecommendationEngine,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";
import { getComicRatings, mergeTasteSignals } from "@/services/ratingService";
import { getLibraryItems } from "@/services/storageService";
import {
  DEFAULT_USER_PREFERENCES,
  type ComicInteraction,
  type UserPreferences,
} from "@/types/preferences";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

const PREFERENCES_KEY = "comicchooser.userPreferences";
const INTERACTIONS_KEY = "comicchooser.comicInteractions";
const MAX_INTERACTIONS = 1000;
const memoryStore = new Map<string, string>();

function hasElectronApi(): boolean {
  return typeof window !== "undefined" && Boolean(window.electronAPI);
}

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = canUseLocalStorage()
      ? localStorage.getItem(key)
      : (memoryStore.get(key) ?? null);

    if (!raw) {
      return fallback;
    }

    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): void {
  const serialized = JSON.stringify(value);

  if (canUseLocalStorage()) {
    localStorage.setItem(key, serialized);
    return;
  }

  memoryStore.set(key, serialized);
}

export async function getUserPreferences(): Promise<UserPreferences> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.getUserPreferences();
  }

  return {
    ...DEFAULT_USER_PREFERENCES,
    ...readLocal<UserPreferences>(PREFERENCES_KEY, DEFAULT_USER_PREFERENCES),
  };
}

export async function saveUserPreferences(
  preferences: UserPreferences,
): Promise<UserPreferences> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.saveUserPreferences(preferences);
  }

  writeLocal(PREFERENCES_KEY, preferences);
  return preferences;
}

export async function getComicInteractions(): Promise<ComicInteraction[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.getComicInteractions();
  }

  return readLocal<ComicInteraction[]>(INTERACTIONS_KEY, []);
}

export async function saveComicInteractions(
  items: ComicInteraction[],
): Promise<ComicInteraction[]> {
  const next = items.slice(0, MAX_INTERACTIONS);

  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.saveComicInteractions(next);
  }

  writeLocal(INTERACTIONS_KEY, next);
  return next;
}

export async function addComicInteraction(
  interaction: ComicInteraction,
): Promise<ComicInteraction[]> {
  const current = await getComicInteractions();
  const filtered = current.filter(
    (item) =>
      !(
        item.comicId === interaction.comicId &&
        item.action === interaction.action
      ),
  );

  return saveComicInteractions([interaction, ...filtered]);
}

export async function getTasteSignals(): Promise<RatedTasteSignal[]> {
  const [ratings, library, backlog] = await Promise.all([
    getComicRatings(),
    getLibraryItems(),
    getBacklogItems(),
  ]);

  const ratingsByComicId = new Map(
    library.map((item) => [item.comic.id, item.userRating] as const),
  );

  for (const rating of ratings) {
    if (!ratingsByComicId.has(rating.comicId)) {
      ratingsByComicId.set(rating.comicId, rating.rating);
    }
  }

  return [
    ...mergeTasteSignals(ratings, library),
    ...backlogToTasteSignals(backlog, ratingsByComicId),
  ];
}

export async function rebuildPreferencesFromTaste(
  signals?: readonly RatedTasteSignal[],
): Promise<UserPreferences> {
  const tasteSignals = signals ?? (await getTasteSignals());
  const engine = new RecommendationEngine();
  const profile = engine.buildTasteProfile(tasteSignals);
  const derived = engine.derivePreferences(profile);
  const current = await getUserPreferences();

  const preferredComicTypes =
    (derived.preferredComicTypes?.length ?? 0) > 0
      ? derived.preferredComicTypes
      : current.preferredComicTypes;

  const next: UserPreferences = {
    favoriteGenres:
      derived.favoriteGenres.length > 0
        ? derived.favoriteGenres
        : current.favoriteGenres,
    dislikedGenres:
      derived.dislikedGenres.length > 0
        ? derived.dislikedGenres
        : current.dislikedGenres,
    favoritePublishers:
      derived.favoritePublishers.length > 0
        ? derived.favoritePublishers
        : current.favoritePublishers,
    ...(preferredComicTypes !== undefined ? { preferredComicTypes } : {}),
  };

  return saveUserPreferences(next);
}

export async function rebuildPreferencesFromLibrary(): Promise<UserPreferences> {
  const library = await getLibraryItems();
  const signals = library
    .map((item) => libraryItemToTasteSignal(item))
    .filter((item): item is RatedTasteSignal => item !== null);

  return rebuildPreferencesFromTaste(signals);
}

export const PreferenceService = {
  getUserPreferences,
  saveUserPreferences,
  getComicInteractions,
  saveComicInteractions,
  addComicInteraction,
  getTasteSignals,
  rebuildPreferencesFromTaste,
  rebuildPreferencesFromLibrary,
};
