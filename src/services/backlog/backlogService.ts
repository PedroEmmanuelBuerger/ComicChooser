import {
  findBacklogItem,
  normalizeBacklogComic,
  removeBacklogItem,
  updateBacklogStatus,
  upsertBacklogItem,
} from "@/services/backlog/backlogStore";
import {
  getLibraryItems,
  upsertLibraryItem,
} from "@/services/storageService";
import type {
  BacklogComic,
  BacklogSortOptions,
  BacklogStatusCounts,
  BacklogStatusFilter,
  BacklogViewOptions,
  ReadingStatus,
} from "@/types/backlog";
import type { Comic } from "@/types/comic";
import type { LibraryItem, UserRating } from "@/types/library";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

const BACKLOG_KEY = "comicchooser.backlogItems";
const memoryStore = new Map<string, string>();

function hasElectronApi(): boolean {
  return typeof window !== "undefined" && Boolean(window.electronAPI?.getBacklogItems);
}

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readLocal(): BacklogComic[] {
  try {
    const raw = canUseLocalStorage()
      ? localStorage.getItem(BACKLOG_KEY)
      : (memoryStore.get(BACKLOG_KEY) ?? null);

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as BacklogComic[];
    return parsed
      .map((item) => normalizeBacklogComic(item))
      .filter((item): item is BacklogComic => item !== null);
  } catch {
    return [];
  }
}

function writeLocal(items: BacklogComic[]): void {
  const serialized = JSON.stringify(items);

  if (canUseLocalStorage()) {
    localStorage.setItem(BACKLOG_KEY, serialized);
    return;
  }

  memoryStore.set(BACKLOG_KEY, serialized);
}

export function countBacklogByStatus(
  items: readonly BacklogComic[],
): BacklogStatusCounts {
  const counts: BacklogStatusCounts = {
    wishlist: 0,
    reading: 0,
    completed: 0,
    abandoned: 0,
    total: items.length,
  };

  for (const item of items) {
    counts[item.status] += 1;
  }

  return counts;
}

export function filterBacklogByStatus(
  items: readonly BacklogComic[],
  statusFilter: BacklogStatusFilter,
): BacklogComic[] {
  if (statusFilter === "all") {
    return [...items];
  }

  return items.filter((item) => item.status === statusFilter);
}

export function sortBacklogItems(
  items: readonly BacklogComic[],
  sort: BacklogSortOptions,
  ratingsByComicId: ReadonlyMap<string, UserRating | null> = new Map(),
): BacklogComic[] {
  const direction = sort.direction === "asc" ? 1 : -1;

  return [...items].sort((a, b) => {
    if (sort.field === "title") {
      return a.comic.title.localeCompare(b.comic.title, "pt-BR") * direction;
    }

    if (sort.field === "addedAt") {
      return (
        (new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()) *
        direction
      );
    }

    if (sort.field === "releaseYear") {
      const yearA = a.comic.releaseYear ?? 0;
      const yearB = b.comic.releaseYear ?? 0;
      return (yearA - yearB) * direction;
    }

    const ratingA = ratingsByComicId.get(a.comic.id) ?? null;
    const ratingB = ratingsByComicId.get(b.comic.id) ?? null;
    const valueA = ratingA ?? -1;
    const valueB = ratingB ?? -1;
    return (valueA - valueB) * direction;
  });
}

export function getBacklogView(
  items: readonly BacklogComic[],
  options: BacklogViewOptions,
): BacklogComic[] {
  const filtered = filterBacklogByStatus(items, options.statusFilter);
  return sortBacklogItems(
    filtered,
    options.sort,
    options.ratingsByComicId ?? new Map(),
  );
}

export function backlogToTasteSignals(
  items: readonly BacklogComic[],
  ratingsByComicId: ReadonlyMap<string, UserRating | null> = new Map(),
): RatedTasteSignal[] {
  const signals: RatedTasteSignal[] = [];

  for (const item of items) {
    const userRating = ratingsByComicId.get(item.comic.id) ?? null;
    const rating =
      item.status === "wishlist"
        ? 3.7
        : item.status === "reading"
          ? 4.6
          : item.status === "completed"
            ? (userRating ?? 4)
            : userRating !== null && userRating <= 2.5
              ? userRating
              : 1.5;

    signals.push({
      comicId: `backlog:${item.comic.id}`,
      rating,
      publisher: item.comic.publisher,
      publisherId: item.comic.publisherId,
      genres: item.comic.genres,
      type: item.comic.type,
      ratedAt: item.updatedAt,
      favorite: item.status === "reading",
    });
  }

  return signals;
}

export async function getBacklogItems(): Promise<BacklogComic[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.getBacklogItems();
  }

  return readLocal();
}

async function syncLibraryFromBacklogLocal(
  item: BacklogComic,
): Promise<void> {
  if (item.status !== "completed" && item.status !== "abandoned") {
    return;
  }

  const libraryStatus = item.status === "completed" ? "completed" : "rejected";
  const now = new Date().toISOString();
  const library = await getLibraryItems();
  const existing = library.find((entry) => entry.comic.id === item.comic.id);
  const libraryItem: LibraryItem = {
    comic: item.comic,
    status: libraryStatus,
    userRating: existing?.userRating ?? null,
    favorite: existing?.favorite ?? false,
    addedAt: existing?.addedAt ?? item.addedAt,
    updatedAt: now,
  };

  await upsertLibraryItem(libraryItem);
}

export async function upsertBacklogComic(input: {
  comic: Comic;
  status: ReadingStatus;
}): Promise<{ items: BacklogComic[]; added: boolean; item: BacklogComic }> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.upsertBacklogItem(input);
  }

  const current = readLocal();
  const result = upsertBacklogItem(current, input.comic, input.status);
  writeLocal(result.items);
  await syncLibraryFromBacklogLocal(result.item);
  return result;
}

export async function setBacklogStatus(
  comicId: string,
  status: ReadingStatus,
): Promise<BacklogComic[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.updateBacklogStatus({ comicId, status });
  }

  const next = updateBacklogStatus(readLocal(), comicId, status);
  writeLocal(next);
  const updated = next.find((item) => item.comic.id === comicId);

  if (updated) {
    await syncLibraryFromBacklogLocal(updated);
  }

  return next;
}

export async function deleteBacklogItem(
  comicId: string,
): Promise<BacklogComic[]> {
  if (hasElectronApi() && window.electronAPI) {
    return window.electronAPI.removeBacklogItem(comicId);
  }

  const next = removeBacklogItem(readLocal(), comicId);
  writeLocal(next);
  return next;
}

export function getBacklogItem(
  items: readonly BacklogComic[],
  comicId: string,
): BacklogComic | undefined {
  return findBacklogItem(items, comicId);
}

export const BacklogService = {
  getBacklogItems,
  upsertBacklogComic,
  setBacklogStatus,
  deleteBacklogItem,
  getBacklogView,
  countBacklogByStatus,
  filterBacklogByStatus,
  sortBacklogItems,
  backlogToTasteSignals,
  getBacklogItem,
};
