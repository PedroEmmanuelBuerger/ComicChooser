import type { Comic, ComicRating } from "@/types/comic";
import { isValidComicRating } from "@/types/comic";
import type { ComicTypeId } from "@/types/comic-type";
import type { LibraryItem } from "@/types/library";
import type { ComicPublisherId } from "@/types/publisher";
import type { RatedTasteSignal } from "@/types/recommendation-engine";
import {
  comicRatingToTasteSignal,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";

const RATINGS_KEY = "comicchooser.comicRatings";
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

function readLocal(): ComicRating[] {
  try {
    const raw = canUseLocalStorage()
      ? localStorage.getItem(RATINGS_KEY)
      : (memoryStore.get(RATINGS_KEY) ?? null);

    if (!raw) {
      return [];
    }

    return (JSON.parse(raw) as ComicRating[]).map(normalizeComicRating);
  } catch {
    return [];
  }
}

function writeLocal(items: ComicRating[]): void {
  const serialized = JSON.stringify(items);

  if (canUseLocalStorage()) {
    localStorage.setItem(RATINGS_KEY, serialized);
    return;
  }

  memoryStore.set(RATINGS_KEY, serialized);
}

function isPublisherId(value: unknown): value is ComicPublisherId {
  return (
    value === "marvel" ||
    value === "dc" ||
    value === "image" ||
    value === "dark-horse" ||
    value === "boom" ||
    value === "idw" ||
    value === "dynamite" ||
    value === "archie" ||
    value === "vertigo" ||
    value === "all"
  );
}

function isComicTypeId(value: unknown): value is ComicTypeId {
  return value === "hq" || value === "graphic-novel" || value === "manga";
}

export function normalizeComicRating(raw: Partial<ComicRating>): ComicRating {
  const now = new Date().toISOString();
  const rating = typeof raw.rating === "number" ? raw.rating : 0.5;

  return {
    comicId: typeof raw.comicId === "string" ? raw.comicId : "",
    rating: isValidComicRating(rating) ? rating : 0.5,
    publisher:
      typeof raw.publisher === "string" && raw.publisher.trim().length > 0
        ? raw.publisher.trim()
        : "Desconhecida",
    publisherId: isPublisherId(raw.publisherId) ? raw.publisherId : "all",
    genres: Array.isArray(raw.genres)
      ? raw.genres
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0)
      : [],
    type: isComicTypeId(raw.type) ? raw.type : "hq",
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

export async function getComicRatings(): Promise<ComicRating[]> {
  if (hasElectronApi() && window.electronAPI) {
    const items = await window.electronAPI.getComicRatings();
    return items.map(normalizeComicRating);
  }

  return readLocal();
}

export async function saveComicRatings(
  items: ComicRating[],
): Promise<ComicRating[]> {
  const normalized = items.map(normalizeComicRating);

  if (hasElectronApi() && window.electronAPI) {
    return (await window.electronAPI.saveComicRatings(normalized)).map(
      normalizeComicRating,
    );
  }

  writeLocal(normalized);
  return normalized;
}

export async function upsertComicRating(input: {
  comicId: string;
  rating: number;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
}): Promise<ComicRating[]> {
  if (!isValidComicRating(input.rating)) {
    throw new Error("Invalid comic rating");
  }

  const current = await getComicRatings();
  const now = new Date().toISOString();
  const existing = current.find((item) => item.comicId === input.comicId);
  const nextItem = normalizeComicRating({
    comicId: input.comicId,
    rating: input.rating,
    publisher: input.publisher,
    publisherId: input.publisherId,
    genres: input.genres,
    type: input.type,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });

  const next = [
    nextItem,
    ...current.filter((item) => item.comicId !== input.comicId),
  ];

  return saveComicRatings(next);
}

export async function upsertComicRatingFromComic(
  comic: Comic,
  rating: number,
): Promise<ComicRating[]> {
  return upsertComicRating({
    comicId: comic.id,
    rating,
    publisher: comic.publisher,
    publisherId: comic.publisherId,
    genres: comic.genres,
    type: comic.type,
  });
}

export async function removeComicRating(
  comicId: string,
): Promise<ComicRating[]> {
  const current = await getComicRatings();
  const next = current.filter((item) => item.comicId !== comicId);
  return saveComicRatings(next);
}

export function mergeTasteSignals(
  ratings: readonly ComicRating[],
  library: readonly LibraryItem[],
): RatedTasteSignal[] {
  const byId = new Map<string, RatedTasteSignal>();

  for (const rating of ratings) {
    byId.set(rating.comicId, comicRatingToTasteSignal(rating));
  }

  for (const item of library) {
    const signal = libraryItemToTasteSignal(item);

    if (!signal) {
      continue;
    }

    const existing = byId.get(signal.comicId);

    if (!existing) {
      byId.set(signal.comicId, signal);
      continue;
    }

    byId.set(signal.comicId, {
      ...existing,
      rating: signal.rating,
      publisher:
        signal.publisher.trim().length > 0
          ? signal.publisher
          : existing.publisher,
      publisherId: signal.publisherId,
      genres:
        signal.genres.length > 0 ? signal.genres : existing.genres,
      type: signal.type,
      ...(signal.ratedAt ? { ratedAt: signal.ratedAt } : {}),
      ...(signal.favorite !== undefined ? { favorite: signal.favorite } : {}),
    });
  }

  return Array.from(byId.values());
}
