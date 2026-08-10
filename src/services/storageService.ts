import {
  removeComicRating,
  upsertComicRatingFromComic,
} from "@/services/ratingService";
import type { HistoryItem } from "@/types/history";
import type { LibraryItem, LibraryStatus, UserRating } from "@/types/library";
import type { UpsertLibraryResult } from "@/types/electron";

const HISTORY_KEY = "comicchooser.recommendationHistory";
const LIBRARY_KEY = "comicchooser.libraryItems";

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

export async function getRecommendationHistory(): Promise<HistoryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.getRecommendationHistory();
  }

  return readLocal<HistoryItem[]>(HISTORY_KEY, []);
}

export async function addRecommendationToHistory(
  item: HistoryItem,
): Promise<HistoryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.addRecommendationToHistory(item);
  }

  const current = readLocal<HistoryItem[]>(HISTORY_KEY, []);
  const latest = current[0];

  if (
    latest &&
    latest.id === item.id &&
    latest.type === item.type &&
    Date.now() - new Date(latest.recommendedAt).getTime() < 2500
  ) {
    return current;
  }

  const next = [item, ...current].slice(0, 500);
  writeLocal(HISTORY_KEY, next);
  return next;
}

export async function getLibraryItems(): Promise<LibraryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.getLibraryItems();
  }

  return readLocal<LibraryItem[]>(LIBRARY_KEY, []);
}

export async function upsertLibraryItem(
  item: LibraryItem,
): Promise<UpsertLibraryResult> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.upsertLibraryItem(item);
  }

  const current = readLocal<LibraryItem[]>(LIBRARY_KEY, []);
  const index = current.findIndex(
    (entry) => entry.comic.id === item.comic.id,
  );

  if (index >= 0) {
    const next = [...current];
    next[index] = item;
    writeLocal(LIBRARY_KEY, next);
    return { items: next, added: false };
  }

  const items = [item, ...current];
  writeLocal(LIBRARY_KEY, items);
  return { items, added: true };
}

export async function updateLibraryStatus(
  comicId: string,
  status: LibraryStatus,
): Promise<LibraryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.updateLibraryStatus({ comicId, status });
  }

  const items = readLocal<LibraryItem[]>(LIBRARY_KEY, []).map((item) => {
    if (item.comic.id !== comicId) {
      return item;
    }

    return {
      ...item,
      status,
      updatedAt: new Date().toISOString(),
    };
  });

  writeLocal(LIBRARY_KEY, items);
  return items;
}

export async function updateLibraryRating(
  comicId: string,
  userRating: UserRating | null,
): Promise<LibraryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.updateLibraryRating({ comicId, userRating });
  }

  const items = readLocal<LibraryItem[]>(LIBRARY_KEY, []).map((item) => {
    if (item.comic.id !== comicId) {
      return item;
    }

    return {
      ...item,
      userRating,
      updatedAt: new Date().toISOString(),
    };
  });

  writeLocal(LIBRARY_KEY, items);

  const rated = items.find((item) => item.comic.id === comicId);

  if (rated && userRating !== null) {
    await upsertComicRatingFromComic(rated.comic, userRating);
  } else if (userRating === null) {
    await removeComicRating(comicId);
  }

  return items;
}

export async function removeLibraryItem(
  comicId: string,
): Promise<LibraryItem[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.removeLibraryItem(comicId);
  }

  const items = readLocal<LibraryItem[]>(LIBRARY_KEY, []).filter(
    (item) => item.comic.id !== comicId,
  );
  writeLocal(LIBRARY_KEY, items);
  return items;
}
