import type { ScoredRecommendation } from "@/types/preferences";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

const CACHE_KEY = "comicchooser.recommendationCache";
const DEFAULT_TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 40;

export interface RecommendationCacheEntry {
  key: string;
  items: ScoredRecommendation[];
  profileFingerprint: string;
  createdAt: string;
  expiresAt: string;
}

interface RecommendationCacheStore {
  entries: RecommendationCacheEntry[];
}

const memoryStore = new Map<string, string>();

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readStore(): RecommendationCacheStore {
  try {
    const raw = canUseLocalStorage()
      ? localStorage.getItem(CACHE_KEY)
      : (memoryStore.get(CACHE_KEY) ?? null);

    if (!raw) {
      return { entries: [] };
    }

    const parsed = JSON.parse(raw) as RecommendationCacheStore;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return { entries: [] };
  }
}

function writeStore(store: RecommendationCacheStore): void {
  const serialized = JSON.stringify(store);

  if (canUseLocalStorage()) {
    localStorage.setItem(CACHE_KEY, serialized);
    return;
  }

  memoryStore.set(CACHE_KEY, serialized);
}

export function buildProfileFingerprint(
  signals: readonly RatedTasteSignal[],
): string {
  return signals
    .map(
      (item) =>
        `${item.comicId}:${String(item.rating)}:${item.favorite ? "1" : "0"}:${item.ratedAt ?? ""}:${item.publisherId}:${item.type}:${item.genres.join(",")}`,
    )
    .sort()
    .join("|");
}

export function getCachedRecommendations(
  key: string,
  profileFingerprint: string,
  now: Date = new Date(),
): ScoredRecommendation[] | null {
  const store = readStore();
  const entry = store.entries.find((item) => item.key === key);

  if (!entry) {
    return null;
  }

  if (entry.profileFingerprint !== profileFingerprint) {
    return null;
  }

  if (new Date(entry.expiresAt).getTime() <= now.getTime()) {
    return null;
  }

  return entry.items;
}

export function setCachedRecommendations(input: {
  key: string;
  items: ScoredRecommendation[];
  profileFingerprint: string;
  ttlMs?: number;
  now?: Date;
}): RecommendationCacheEntry {
  const now = input.now ?? new Date();
  const ttlMs = input.ttlMs ?? DEFAULT_TTL_MS;
  const entry: RecommendationCacheEntry = {
    key: input.key,
    items: input.items,
    profileFingerprint: input.profileFingerprint,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
  };

  const store = readStore();
  const nextEntries = [
    entry,
    ...store.entries.filter((item) => item.key !== input.key),
  ]
    .filter((item) => new Date(item.expiresAt).getTime() > now.getTime())
    .slice(0, MAX_ENTRIES);

  writeStore({ entries: nextEntries });
  return entry;
}

export function clearRecommendationCache(): void {
  if (canUseLocalStorage()) {
    localStorage.removeItem(CACHE_KEY);
    return;
  }

  memoryStore.delete(CACHE_KEY);
}

export const RecommendationCacheService = {
  buildProfileFingerprint,
  getCachedRecommendations,
  setCachedRecommendations,
  clearRecommendationCache,
};
