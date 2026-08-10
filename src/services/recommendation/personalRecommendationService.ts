import { COMIC_TYPE_OPTIONS } from "@/data/comic-types";
import { COMIC_PUBLISHERS } from "@/data/publishers";
import {
  backlogToTasteSignals,
  getBacklogItems,
} from "@/services/backlog/backlogService";
import { getTasteSignals } from "@/services/preferenceService";
import {
  RecommendationEngine,
  favoritesFromLibrary,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";
import {
  buildProfileFingerprint,
  getCachedRecommendations,
  setCachedRecommendations,
} from "@/services/recommendation/recommendationCacheService";
import { getRandomRecommendation } from "@/services/recommendation/recommendationService";
import type { BacklogComic } from "@/types/backlog";
import { SURPRISE_GENRE } from "@/types/genre";
import type { LibraryItem } from "@/types/library";
import type { ScoredRecommendation } from "@/types/preferences";
import type { ComicPublisherId } from "@/types/publisher";
import type { RecommendationResult } from "@/types/recommendation";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

function comicIdFromTasteSignal(comicId: string): string {
  return comicId.startsWith("backlog:")
    ? comicId.slice("backlog:".length)
    : comicId;
}

const DEFAULT_LIMIT = 12;
const CANDIDATE_POOL = 10;

function toCandidate(result: RecommendationResult) {
  return {
    id: result.id,
    title: result.title,
    publisher: result.publisher,
    publisherId: result.publisherId,
    genres: result.genres.length > 0 ? result.genres : [result.genre],
    type: result.type,
  };
}

function toScoredRecommendation(
  result: RecommendationResult,
  score: number,
  reason: string,
): ScoredRecommendation {
  return {
    id: result.id,
    type: result.type,
    title: result.title,
    year: result.releaseYear ? String(result.releaseYear) : "—",
    coverUrl: result.coverUrl,
    genres: result.genres.length > 0 ? result.genres : [result.genre],
    overview: result.description,
    communityRating: result.communityRating ?? 0,
    compatibility: Math.round(score),
    reason,
  };
}

function resolvePublisher(publisherId?: ComicPublisherId) {
  if (!publisherId || publisherId === "all") {
    return (
      COMIC_PUBLISHERS.find((item) => item.id === "all") ?? COMIC_PUBLISHERS[0]
    );
  }

  return (
    COMIC_PUBLISHERS.find((item) => item.id === publisherId) ??
    COMIC_PUBLISHERS.find((item) => item.id === "all") ??
    COMIC_PUBLISHERS[0]
  );
}

function resolveComicType(
  signals: readonly RatedTasteSignal[],
  favorites: readonly RatedTasteSignal[],
) {
  const source = favorites.length > 0 ? favorites : signals;
  const counts = new Map<string, number>();

  for (const signal of source) {
    if (signal.rating < 4 && !signal.favorite) {
      continue;
    }

    counts.set(signal.type, (counts.get(signal.type) ?? 0) + 1);
  }

  const preferred = Array.from(counts.entries()).sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0];

  return (
    COMIC_TYPE_OPTIONS.find((item) => item.id === preferred) ??
    COMIC_TYPE_OPTIONS.find((item) => item.id === "hq") ??
    COMIC_TYPE_OPTIONS[0]
  );
}

async function collectCandidatePool(input: {
  publisher: NonNullable<ReturnType<typeof resolvePublisher>>;
  comicType: NonNullable<ReturnType<typeof resolveComicType>>;
  excludeIds: Set<string>;
  dislikedIds: Set<string>;
  completedIds: Set<string>;
  signal?: AbortSignal;
}): Promise<RecommendationResult[]> {
  const pool: RecommendationResult[] = [];
  const seen = new Set<string>();

  for (let attempt = 0; attempt < CANDIDATE_POOL; attempt += 1) {
    if (input.signal?.aborted) {
      break;
    }

    try {
      const candidate = await getRandomRecommendation({
        publisher: input.publisher,
        comicType: input.comicType,
        selectedGenre: SURPRISE_GENRE,
        excludeIds: [...input.excludeIds, ...seen],
        dislikedIds: input.dislikedIds,
        completedIds: input.completedIds,
        excludeReadComics: true,
        considerPreferences: false,
        ...(input.signal ? { signal: input.signal } : {}),
      });

      if (seen.has(candidate.id)) {
        continue;
      }

      seen.add(candidate.id);
      pool.push(candidate);
    } catch {
      break;
    }
  }

  return pool;
}

export const PersonalRecommendationService = {
  async getPersonalizedRecommendations(input: {
    library: readonly LibraryItem[];
    backlog?: readonly BacklogComic[];
    publisherId?: ComicPublisherId;
    signal?: AbortSignal;
    limit?: number;
    tasteSignals?: readonly RatedTasteSignal[];
    bypassCache?: boolean;
  }): Promise<ScoredRecommendation[]> {
    const limit = input.limit ?? DEFAULT_LIMIT;
    const backlog = input.backlog ?? (await getBacklogItems());
    const ratingsByComicId = new Map(
      input.library.map((item) => [item.comic.id, item.userRating] as const),
    );
    const librarySignals = input.library
      .map((item) => libraryItemToTasteSignal(item))
      .filter((item): item is RatedTasteSignal => item !== null);
    const backlogSignals = backlogToTasteSignals(backlog, ratingsByComicId);
    const tasteSignals =
      input.tasteSignals ??
      (librarySignals.length > 0 || backlogSignals.length > 0
        ? [...librarySignals, ...backlogSignals]
        : await getTasteSignals());
    const favorites = favoritesFromLibrary(input.library);
    const fingerprint = buildProfileFingerprint([...tasteSignals, ...favorites]);
    const cacheKey = `personal:${input.publisherId ?? "all"}:${String(limit)}`;

    if (!input.bypassCache) {
      const cached = getCachedRecommendations(cacheKey, fingerprint);

      if (cached) {
        return cached.slice(0, limit);
      }
    }

    const engine = new RecommendationEngine();
    const profile = engine.buildTasteProfile(tasteSignals, { favorites });
    const publisher = resolvePublisher(input.publisherId);
    const comicType = resolveComicType(tasteSignals, favorites);

    if (!publisher || !comicType) {
      return [];
    }

    const excludeIds = new Set([
      ...input.library.map((item) => item.comic.id),
      ...backlog.map((item) => item.comic.id),
      ...tasteSignals.map((item) => comicIdFromTasteSignal(item.comicId)),
    ]);
    const dislikedIds = new Set([
      ...input.library
        .filter((item) => item.status === "rejected")
        .map((item) => item.comic.id),
      ...backlog
        .filter((item) => item.status === "abandoned")
        .map((item) => item.comic.id),
    ]);
    const completedIds = new Set([
      ...input.library
        .filter((item) => item.status === "completed")
        .map((item) => item.comic.id),
      ...backlog
        .filter((item) => item.status === "completed")
        .map((item) => item.comic.id),
    ]);

    const pool = await collectCandidatePool({
      publisher,
      comicType,
      excludeIds,
      dislikedIds,
      completedIds,
      ...(input.signal ? { signal: input.signal } : {}),
    });

    if (pool.length === 0) {
      return [];
    }

    const ranked =
      favorites.length > 0
        ? engine.rankSimilarToFavorites(
            pool.map((item) => ({ ...toCandidate(item), result: item })),
            profile,
            { includeExploration: true },
          )
        : engine.rankCandidates(
            pool.map((item) => ({ ...toCandidate(item), result: item })),
            profile,
            { includeExploration: true },
          );

    const scored = ranked.slice(0, limit).map((entry) =>
      toScoredRecommendation(
        entry.candidate.result,
        entry.score,
        entry.breakdown.reasons[0] ??
          (profile.isColdStart
            ? "Sugestão para descoberta inicial"
            : "Recomendado com base no seu perfil"),
      ),
    );

    setCachedRecommendations({
      key: cacheKey,
      items: scored,
      profileFingerprint: fingerprint,
    });

    return scored;
  },
};
