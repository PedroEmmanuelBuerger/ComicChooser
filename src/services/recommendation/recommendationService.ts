import { getPublisherGcdIds } from "@/data/publishers";
import {
  buildIssueDescription,
  buildIssueTitle,
  extractGenresFromIssue,
  extractIssueIdFromApiUrl,
  extractReleaseYear,
  getIssue,
  GcdServiceError,
  searchSeries,
} from "@/services/gcd";
import { logError, logInfo } from "@/services/loggerService";
import { RecommendationEngine } from "@/services/recommendation/RecommendationEngine";
import type { ComicTypeId, ComicTypeOption } from "@/types/comic-type";
import type { GcdIssue, GcdSeries } from "@/types/gcd";
import {
  isSurpriseGenre,
  type GenreOption,
  type GenreSelection,
} from "@/types/genre";
import type { ComicPublisher } from "@/types/publisher";
import type { RecommendationResult } from "@/types/recommendation";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

export type RecommendationSearchMode = "random" | "expand";

export interface GetRecommendationInput {
  publisher: ComicPublisher;
  comicType: ComicTypeOption;
  selectedGenre: GenreSelection;
  excludeIds?: readonly string[];
  excludeReadComics?: boolean;
  completedIds?: ReadonlySet<string> | readonly string[];
  dislikedIds?: ReadonlySet<string> | readonly string[];
  considerPreferences?: boolean;
  tasteSignals?: readonly RatedTasteSignal[];
  allowReadOverride?: boolean;
  searchMode?: RecommendationSearchMode;
  signal?: AbortSignal;
  candidatePoolSize?: number;
}

export class RecommendationServiceError extends Error {
  readonly code: string | undefined;

  constructor(message: string, options?: { code?: string; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = "RecommendationServiceError";
    this.code = options?.code;
  }
}

const DEFAULT_MAX_ATTEMPTS = 10;
const SURPRISE_MAX_ATTEMPTS = 14;
const EXPAND_MAX_ATTEMPTS = 16;
const DEFAULT_MAX_PAGES = 120;
const SURPRISE_MAX_PAGES = 240;
const EXPAND_MAX_PAGES = 360;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandomItem<T>(items: readonly T[]): T {
  const item = items[randomInt(0, items.length - 1)];

  if (item === undefined) {
    throw new RecommendationServiceError(
      "Unable to pick a recommendation from an empty list.",
      { code: "EMPTY_RESULTS" },
    );
  }

  return item;
}

function toIdSet(
  value: ReadonlySet<string> | readonly string[] | undefined,
): Set<string> {
  if (!value) {
    return new Set<string>();
  }

  if (value instanceof Set) {
    return new Set<string>(Array.from(value));
  }

  return new Set<string>(value);
}

function matchesComicType(series: GcdSeries, type: ComicTypeId): boolean {
  const format = series.publishingFormat.toLowerCase();
  const language = series.language.toLowerCase();
  const country = series.country.toLowerCase();
  const name = series.name.toLowerCase();

  const isMangaSignal =
    language === "ja" ||
    country === "jp" ||
    format.includes("manga") ||
    name.includes("manga");

  const isGraphicNovelSignal =
    format.includes("graphic novel") ||
    format.includes("collected edition") ||
    format.includes("omnibus") ||
    format.includes("trade paperback") ||
    format.includes("hardcover") ||
    format.includes("album");

  if (type === "manga") {
    return isMangaSignal;
  }

  if (type === "graphic-novel") {
    return isGraphicNovelSignal && !isMangaSignal;
  }

  return !isMangaSignal && !isGraphicNovelSignal;
}

function issueMatchesGenre(issue: GcdIssue, genre: GenreOption): boolean {
  const haystack = extractGenresFromIssue(issue).join(" ; ").toLowerCase();

  if (haystack.length === 0) {
    return false;
  }

  return genre.gcdKeywords.some((keyword) =>
    haystack.includes(keyword.toLowerCase()),
  );
}

function hasCover(issue: GcdIssue): boolean {
  return typeof issue.coverUrl === "string" && issue.coverUrl.trim().length > 0;
}

function mapRecommendation(input: {
  issue: GcdIssue;
  publisher: ComicPublisher;
  comicType: ComicTypeOption;
  selectedGenre: GenreSelection;
}): RecommendationResult {
  const genres = extractGenresFromIssue(input.issue);
  const releaseYear = extractReleaseYear(input.issue);
  const pageCount =
    input.issue.pageCount !== null
      ? Math.max(1, Math.round(input.issue.pageCount))
      : undefined;
  const surprise = isSurpriseGenre(input.selectedGenre);

  return {
    id: String(input.issue.id),
    gcdIssueId: input.issue.id,
    ...(input.issue.seriesId !== null
      ? { gcdSeriesId: input.issue.seriesId }
      : {}),
    title: buildIssueTitle(input.issue),
    description: buildIssueDescription(input.issue),
    coverUrl: input.issue.coverUrl?.trim() ?? "",
    type: input.comicType.id,
    genre: surprise
      ? (genres[0] ?? "Surpresa")
      : input.selectedGenre.name,
    genres,
    genreId: surprise ? "random" : input.selectedGenre.id,
    isSurpriseMode: surprise,
    publisherId: input.publisher.id,
    publisher: input.publisher.name,
    ...(releaseYear !== undefined ? { releaseYear } : {}),
    ...(pageCount !== undefined ? { pageCount } : {}),
  };
}

function toRecommendationError(error: unknown): RecommendationServiceError {
  if (error instanceof RecommendationServiceError) {
    return error;
  }

  if (error instanceof GcdServiceError) {
    return new RecommendationServiceError(error.message, {
      code: error.code ?? "NETWORK_ERROR",
      cause: error,
    });
  }

  if (error instanceof Error) {
    return new RecommendationServiceError(error.message, {
      code: "UNKNOWN",
      cause: error,
    });
  }

  return new RecommendationServiceError("Unexpected recommendation error.", {
    code: "UNKNOWN",
    cause: error,
  });
}

function resolveMaxPages(mode: RecommendationSearchMode, surprise: boolean): number {
  if (mode === "expand") {
    return EXPAND_MAX_PAGES;
  }

  return surprise ? SURPRISE_MAX_PAGES : DEFAULT_MAX_PAGES;
}

function resolveMaxAttempts(
  mode: RecommendationSearchMode,
  surprise: boolean,
): number {
  if (mode === "expand") {
    return EXPAND_MAX_ATTEMPTS;
  }

  return surprise ? SURPRISE_MAX_ATTEMPTS : DEFAULT_MAX_ATTEMPTS;
}

const PREFERENCE_POOL_SIZE = 5;

async function findSingleRecommendation(
  input: GetRecommendationInput,
  softExclude: Set<string>,
  hardExclude: Set<string>,
): Promise<{
  result: RecommendationResult | null;
  sawHardExcludedOnly: boolean;
  lastError: RecommendationServiceError | null;
}> {
  const surprise = isSurpriseGenre(input.selectedGenre);
  const searchMode = input.searchMode ?? "random";
  const publisherIds = getPublisherGcdIds(input.publisher);
  const maxAttempts = resolveMaxAttempts(searchMode, surprise);
  const maxPages = resolveMaxPages(searchMode, surprise);
  let sawHardExcludedOnly = false;
  let lastError: RecommendationServiceError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (input.signal?.aborted) {
      throw new RecommendationServiceError("Recommendation request aborted.", {
        code: "UNKNOWN",
      });
    }

    try {
      const publisherId =
        publisherIds.length > 0 ? pickRandomItem(publisherIds) : undefined;

      const probe = await searchSeries({
        ...(publisherId !== undefined ? { publisher: publisherId } : {}),
        page: 1,
        ...(input.signal ? { signal: input.signal } : {}),
      });

      if (probe.results.length === 0) {
        continue;
      }

      const pageSize = Math.max(probe.results.length, 1);
      const totalPages = Math.max(1, Math.ceil(probe.count / pageSize));
      const cappedPages = Math.min(totalPages, maxPages);
      const page =
        attempt === 0 ? 1 : randomInt(1, Math.max(1, cappedPages));

      const pageResult =
        page === 1
          ? probe
          : await searchSeries({
              ...(publisherId !== undefined ? { publisher: publisherId } : {}),
              page,
              ...(input.signal ? { signal: input.signal } : {}),
            });

      const typedSeries = pageResult.results.filter(
        (series) =>
          series.activeIssueUrls.length > 0 &&
          matchesComicType(series, input.comicType.id),
      );

      if (typedSeries.length === 0) {
        continue;
      }

      const seriesPool =
        surprise || searchMode === "expand"
          ? typedSeries
          : typedSeries.slice(0, Math.min(typedSeries.length, 24));

      const series = pickRandomItem(seriesPool);
      const issueUrl = pickRandomItem(series.activeIssueUrls);
      const issueId = extractIssueIdFromApiUrl(issueUrl);

      if (issueId === null) {
        continue;
      }

      const issueKey = String(issueId);

      if (hardExclude.has(issueKey)) {
        sawHardExcludedOnly = true;
        continue;
      }

      if (softExclude.has(issueKey)) {
        continue;
      }

      const issue = await getIssue(issueId, input.signal ?? undefined);

      if (!surprise && !isSurpriseGenre(input.selectedGenre)) {
        if (!issueMatchesGenre(issue, input.selectedGenre)) {
          continue;
        }
      }

      if (
        !hasCover(issue) &&
        searchMode === "random" &&
        attempt < maxAttempts - 2
      ) {
        continue;
      }

      return {
        result: mapRecommendation({
          issue,
          publisher: input.publisher,
          comicType: input.comicType,
          selectedGenre: input.selectedGenre,
        }),
        sawHardExcludedOnly,
        lastError,
      };
    } catch (error) {
      const mapped = toRecommendationError(error);

      if (mapped.code === "RATE_LIMIT") {
        throw mapped;
      }

      lastError = mapped;
    }
  }

  return { result: null, sawHardExcludedOnly, lastError };
}

export async function getRandomRecommendation(
  input: GetRecommendationInput,
): Promise<RecommendationResult> {
  logInfo("recommendation", "Iniciando recomendação", {
    publisherId: input.publisher.id,
    comicType: input.comicType.id,
    genre: isSurpriseGenre(input.selectedGenre)
      ? "surprise"
      : input.selectedGenre.name,
    considerPreferences: Boolean(input.considerPreferences),
    excludeReadComics: Boolean(input.excludeReadComics),
  });

  try {
    const softExclude = toIdSet(input.excludeIds);
    const dislikedIds = toIdSet(input.dislikedIds);
    const completedIds = toIdSet(input.completedIds);
    const hardExclude = new Set<string>([
      ...dislikedIds,
      ...(input.excludeReadComics && !input.allowReadOverride
        ? completedIds
        : []),
    ]);

    const publisherIds = getPublisherGcdIds(input.publisher);

    if (input.publisher.id !== "all" && publisherIds.length === 0) {
      throw new RecommendationServiceError(
        "Selected publisher is not mapped to GCD.",
        { code: "MISSING_PUBLISHER" },
      );
    }

    const usePreferences =
      Boolean(input.considerPreferences) &&
      (input.tasteSignals?.length ?? 0) > 0;
    const poolSize = usePreferences
      ? Math.max(1, input.candidatePoolSize ?? PREFERENCE_POOL_SIZE)
      : 1;

    const pool: RecommendationResult[] = [];
    let sawHardExcludedOnly = false;
    let lastError: RecommendationServiceError | null = null;
    const localExclude = new Set(softExclude);

    for (let index = 0; index < poolSize; index += 1) {
      const found = await findSingleRecommendation(
        input,
        localExclude,
        hardExclude,
      );

      sawHardExcludedOnly = sawHardExcludedOnly || found.sawHardExcludedOnly;

      if (found.lastError) {
        lastError = found.lastError;
      }

      if (!found.result) {
        break;
      }

      pool.push(found.result);
      localExclude.add(found.result.id);
    }

    if (pool.length === 0) {
      if (sawHardExcludedOnly && hardExclude.size > 0) {
        throw new RecommendationServiceError(
          "You already marked all found titles as completed.",
          { code: "ALL_COMPLETED" },
        );
      }

      throw (
        lastError ??
        new RecommendationServiceError(
          "Unable to find a recommendation with the selected filters.",
          { code: "NO_RECOMMENDATION" },
        )
      );
    }

    if (!usePreferences || !input.tasteSignals) {
      const result = pool[0] as RecommendationResult;
      logInfo("recommendation", "Recomendação encontrada", {
        id: result.id,
        title: result.title,
      });
      return result;
    }

    const engine = new RecommendationEngine();
    const profile = engine.buildTasteProfile(input.tasteSignals);
    const selected = engine.selectCandidate(
      pool.map((item) => ({
        id: item.id,
        title: item.title,
        publisher: item.publisher,
        publisherId: item.publisherId,
        genres: item.genres.length > 0 ? item.genres : [item.genre],
        type: item.type,
        result: item,
      })),
      profile,
    );

    const result = selected?.result ?? pool[0];

    if (!result) {
      throw new RecommendationServiceError(
        "Unable to find a recommendation with the selected filters.",
        { code: "NO_RECOMMENDATION" },
      );
    }

    logInfo("recommendation", "Recomendação encontrada", {
      id: result.id,
      title: result.title,
      scored: Boolean(selected),
    });
    return result;
  } catch (error) {
    logError("recommendation", "Falha na recomendação", {
      message: error instanceof Error ? error.message : String(error),
      code:
        error instanceof RecommendationServiceError ? error.code : undefined,
    });
    throw error;
  }
}
