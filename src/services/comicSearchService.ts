import { COMIC_PUBLISHERS } from "@/data/publishers";
import {
  buildIssueDescription,
  buildIssueTitle,
  extractCharactersFromIssue,
  extractCharactersFromStory,
  extractCreatorsFromIssue,
  extractCreatorsFromStory,
  extractGenresFromIssue,
  extractGenresFromStory,
  extractIssueIdFromApiUrl,
  extractReleaseYear,
  GcdServiceError,
  getIssue,
  getSeriesOverview,
  searchPublishers,
  searchSeriesByName,
} from "@/services/gcd";
import {
  RecommendationEngine,
} from "@/services/recommendation/RecommendationEngine";
import type { Comic } from "@/types/comic";
import type { ComicTypeId } from "@/types/comic-type";
import type {
  ComicSearchInput,
  ComicSearchMode,
  SearchComicDetails,
  SearchComicResult,
  SimilarComicsInput,
} from "@/types/comic-search";
import type { GcdIssue, GcdSeries, GcdSeriesOverviewItem } from "@/types/gcd";
import type { ComicPublisherId } from "@/types/publisher";
import type {
  RatedTasteSignal,
  RecommendationCandidate,
} from "@/types/recommendation-engine";

const DEFAULT_LIMIT = 12;
const SERIES_SCAN_LIMIT = 18;
const PUBLISHER_SERIES_PAGES = 8;

export class ComicSearchServiceError extends Error {
  readonly code: string | undefined;

  constructor(message: string, options?: { code?: string; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = "ComicSearchServiceError";
    this.code = options?.code;
  }
}

function toSearchError(error: unknown): ComicSearchServiceError {
  if (error instanceof ComicSearchServiceError) {
    return error;
  }

  if (error instanceof GcdServiceError) {
    return new ComicSearchServiceError(error.message, {
      code: error.code ?? "NETWORK_ERROR",
      cause: error,
    });
  }

  if (error instanceof Error) {
    return new ComicSearchServiceError(error.message, {
      code: "UNKNOWN",
      cause: error,
    });
  }

  return new ComicSearchServiceError("Unexpected search error.", {
    code: "UNKNOWN",
    cause: error,
  });
}

function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ");
}

function includesInsensitive(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function mapPublisherId(gcdPublisherId: number | null): ComicPublisherId {
  if (gcdPublisherId === null) {
    return "all";
  }

  const match = COMIC_PUBLISHERS.find(
    (item) => item.gcdPublisherId === gcdPublisherId,
  );

  return match?.id ?? "all";
}

function mapPublisherName(
  gcdPublisherId: number | null,
  fallback: string,
): string {
  if (gcdPublisherId === null) {
    return fallback || "Desconhecida";
  }

  const match = COMIC_PUBLISHERS.find(
    (item) => item.gcdPublisherId === gcdPublisherId,
  );

  return match?.name ?? (fallback.length > 0 ? fallback : "Desconhecida");
}

function inferComicType(series: GcdSeries): ComicTypeId {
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

  if (isMangaSignal) {
    return "manga";
  }

  if (isGraphicNovelSignal) {
    return "graphic-novel";
  }

  return "hq";
}

function yearFromOverview(item: GcdSeriesOverviewItem): number | undefined {
  const fromKey = Number.parseInt(item.keyDate.slice(0, 4), 10);

  if (Number.isFinite(fromKey)) {
    return fromKey;
  }

  const digits = item.publicationDate.replace(/\D/g, "");
  const fromPublication = Number.parseInt(digits.slice(-4), 10);
  return Number.isFinite(fromPublication) ? fromPublication : undefined;
}

function pickOverviewIssue(
  items: readonly GcdSeriesOverviewItem[],
): GcdSeriesOverviewItem | null {
  const withCover = items.find((item) => item.coverUrl.trim().length > 0);
  return withCover ?? items[0] ?? null;
}

function mapFromSeriesOverview(
  series: GcdSeries,
  overview: GcdSeriesOverviewItem,
): SearchComicResult {
  const story = overview.longestStory;
  const genres = extractGenresFromStory(story);
  const creators = extractCreatorsFromStory(story);
  const characters = extractCharactersFromStory(story);
  const description = story?.synopsis.trim() || series.notes.trim() || "";
  const number = overview.number.trim();
  const title =
    number.length > 0 ? `${series.name} #${number}` : series.name;
  const releaseYear = yearFromOverview(overview);
  const publisherId = mapPublisherId(series.publisherId);

  return {
    id: String(overview.issueId),
    title,
    description,
    coverUrl: overview.coverUrl,
    publisher: mapPublisherName(series.publisherId, "Desconhecida"),
    publisherId,
    type: inferComicType(series),
    genres,
    creators,
    characters,
    ...(releaseYear !== undefined ? { releaseYear } : {}),
    seriesId: series.id,
    seriesName: series.name,
  };
}

function mapFromIssue(series: GcdSeries, issue: GcdIssue): SearchComicResult {
  const releaseYear = extractReleaseYear(issue);
  const pageCount =
    issue.pageCount !== null
      ? Math.max(1, Math.round(issue.pageCount))
      : undefined;

  return {
    id: String(issue.id),
    title: buildIssueTitle(issue),
    description: buildIssueDescription(issue) || series.notes.trim(),
    coverUrl: issue.coverUrl?.trim() ?? "",
    publisher: mapPublisherName(
      series.publisherId,
      issue.indiciaPublisher || "Desconhecida",
    ),
    publisherId: mapPublisherId(series.publisherId),
    type: inferComicType(series),
    genres: extractGenresFromIssue(issue),
    creators: extractCreatorsFromIssue(issue),
    characters: extractCharactersFromIssue(issue),
    ...(releaseYear !== undefined ? { releaseYear } : {}),
    ...(pageCount !== undefined ? { pageCount } : {}),
    seriesId: series.id,
    seriesName: series.name,
  };
}

async function hydrateSeries(
  series: GcdSeries,
  signal?: AbortSignal,
): Promise<SearchComicResult | null> {
  try {
    const overview = await getSeriesOverview(series.id, signal);
    const picked = pickOverviewIssue(overview);

    if (picked) {
      return mapFromSeriesOverview(series, picked);
    }
  } catch {
    // fallback below
  }

  const issueUrl = series.activeIssueUrls[0];

  if (!issueUrl) {
    return null;
  }

  const issueId = extractIssueIdFromApiUrl(issueUrl);

  if (issueId === null) {
    return null;
  }

  try {
    const issue = await getIssue(issueId, signal);
    return mapFromIssue(series, issue);
  } catch {
    return null;
  }
}

async function mapSeriesPool(
  seriesList: readonly GcdSeries[],
  limit: number,
  signal?: AbortSignal,
): Promise<SearchComicResult[]> {
  const results: SearchComicResult[] = [];

  for (const series of seriesList) {
    if (signal?.aborted) {
      break;
    }

    if (results.length >= limit) {
      break;
    }

    const mapped = await hydrateSeries(series, signal);

    if (mapped) {
      results.push(mapped);
    }
  }

  return results;
}

function matchesCharacter(result: SearchComicResult, query: string): boolean {
  if (includesInsensitive(result.title, query)) {
    return true;
  }

  if (includesInsensitive(result.seriesName ?? "", query)) {
    return true;
  }

  return result.characters.some((character) =>
    includesInsensitive(character, query),
  );
}

function matchesAuthor(result: SearchComicResult, query: string): boolean {
  return result.creators.some((creator) => includesInsensitive(creator, query));
}

async function resolvePublisherIds(
  query: string,
  signal?: AbortSignal,
): Promise<number[]> {
  const normalized = query.toLowerCase();
  const local = COMIC_PUBLISHERS.filter(
    (item) =>
      item.gcdPublisherId !== undefined &&
      includesInsensitive(item.name, normalized),
  ).map((item) => item.gcdPublisherId as number);

  if (local.length > 0) {
    return [...new Set(local)];
  }

  const remote = await searchPublishers(query, 1, signal);
  const filtered = remote.results.filter((item) =>
    includesInsensitive(item.name, query),
  );

  return filtered.map((item) => item.id);
}

async function searchSeriesForPublisher(
  publisherIds: readonly number[],
  query: string,
  signal?: AbortSignal,
): Promise<GcdSeries[]> {
  const byName = await searchSeriesByName(query, 1, signal);
  const fromName = byName.results.filter(
    (series) =>
      series.publisherId !== null && publisherIds.includes(series.publisherId),
  );

  if (fromName.length >= SERIES_SCAN_LIMIT) {
    return fromName.slice(0, SERIES_SCAN_LIMIT);
  }

  const collected = [...fromName];
  const seen = new Set(collected.map((item) => item.id));

  for (let page = 1; page <= PUBLISHER_SERIES_PAGES; page += 1) {
    if (signal?.aborted || collected.length >= SERIES_SCAN_LIMIT) {
      break;
    }

    const response = await searchSeriesByName(
      query.length >= 2 ? query : "a",
      page,
      signal,
    );

    for (const series of response.results) {
      if (
        series.publisherId !== null &&
        publisherIds.includes(series.publisherId) &&
        !seen.has(series.id)
      ) {
        seen.add(series.id);
        collected.push(series);
      }

      if (collected.length >= SERIES_SCAN_LIMIT) {
        break;
      }
    }

    if (!response.next) {
      break;
    }
  }

  return collected;
}

async function searchByMode(
  mode: ComicSearchMode,
  query: string,
  signal?: AbortSignal,
): Promise<GcdSeries[]> {
  if (mode === "publisher") {
    const publisherIds = await resolvePublisherIds(query, signal);

    if (publisherIds.length === 0) {
      return [];
    }

    return searchSeriesForPublisher(publisherIds, query, signal);
  }

  const response = await searchSeriesByName(query, 1, signal);
  return response.results.slice(0, SERIES_SCAN_LIMIT);
}

function toCandidate(result: SearchComicResult): RecommendationCandidate {
  return {
    id: result.id,
    title: result.title,
    publisher: result.publisher,
    publisherId: result.publisherId,
    genres: result.genres,
    type: result.type,
  };
}

function seedToTasteSignal(seed: SearchComicResult): RatedTasteSignal {
  return {
    comicId: seed.id,
    rating: 5,
    publisher: seed.publisher,
    publisherId: seed.publisherId,
    genres: seed.genres.length > 0 ? seed.genres : ["Sem gênero"],
    type: seed.type,
  };
}

export function toComic(result: SearchComicResult): Comic {
  return {
    id: result.id,
    title: result.title,
    description: result.description,
    coverUrl: result.coverUrl,
    publisher: result.publisher,
    publisherId: result.publisherId,
    genres: result.genres,
    type: result.type,
    ...(result.releaseYear !== undefined
      ? { releaseYear: result.releaseYear }
      : {}),
    ...(result.pageCount !== undefined ? { pageCount: result.pageCount } : {}),
    ...(result.communityRating !== undefined
      ? { communityRating: result.communityRating }
      : {}),
  };
}

export async function searchComics(
  input: ComicSearchInput,
): Promise<SearchComicResult[]> {
  const query = normalizeQuery(input.query);
  const limit = input.limit ?? DEFAULT_LIMIT;

  if (query.length < 2) {
    return [];
  }

  try {
    const seriesList = await searchByMode(input.mode, query, input.signal);
    const hydrated = await mapSeriesPool(seriesList, limit * 2, input.signal);

    if (input.mode === "character") {
      const filtered = hydrated.filter((item) => matchesCharacter(item, query));
      return (filtered.length > 0 ? filtered : hydrated).slice(0, limit);
    }

    if (input.mode === "author") {
      const filtered = hydrated.filter((item) => matchesAuthor(item, query));
      return (filtered.length > 0 ? filtered : hydrated).slice(0, limit);
    }

    return hydrated.slice(0, limit);
  } catch (error) {
    throw toSearchError(error);
  }
}

export async function getComicDetails(
  id: string,
  signal?: AbortSignal,
): Promise<SearchComicDetails | null> {
  const issueId = Number(id);

  if (!Number.isFinite(issueId)) {
    return null;
  }

  try {
    const issue = await getIssue(issueId, signal);
    const releaseYear = extractReleaseYear(issue);
    const pageCount =
      issue.pageCount !== null
        ? Math.max(1, Math.round(issue.pageCount))
        : undefined;

    return {
      id: String(issue.id),
      title: buildIssueTitle(issue),
      description: buildIssueDescription(issue),
      coverUrl: issue.coverUrl?.trim() ?? "",
      publisher: issue.indiciaPublisher || "Desconhecida",
      publisherId: "all",
      type: "hq",
      genres: extractGenresFromIssue(issue),
      creators: extractCreatorsFromIssue(issue),
      characters: extractCharactersFromIssue(issue),
      editing: issue.editing,
      ...(releaseYear !== undefined ? { releaseYear } : {}),
      ...(pageCount !== undefined ? { pageCount } : {}),
      ...(issue.seriesId !== null ? { seriesId: issue.seriesId } : {}),
      seriesName: issue.seriesName,
    };
  } catch (error) {
    throw toSearchError(error);
  }
}

export async function findSimilarComics(
  input: SimilarComicsInput,
): Promise<SearchComicResult[]> {
  const limit = input.limit ?? 8;
  const exclude = new Set<string>([
    input.seed.id,
    ...(input.excludeIds
      ? input.excludeIds instanceof Set
        ? Array.from(input.excludeIds)
        : input.excludeIds
      : []),
  ]);

  try {
    const querySeed =
      input.seed.genres[0] ||
      input.seed.seriesName ||
      input.seed.title.split(/[:#]/)[0] ||
      input.seed.publisher;

    const seriesList = await searchSeriesByName(
      normalizeQuery(querySeed),
      1,
      input.signal,
    );

    const publisherFiltered = seriesList.results.filter((series) => {
      if (input.seed.publisherId === "all") {
        return true;
      }

      return mapPublisherId(series.publisherId) === input.seed.publisherId;
    });

    const poolSeries =
      publisherFiltered.length > 0
        ? publisherFiltered
        : seriesList.results;

    const candidates = await mapSeriesPool(
      poolSeries.slice(0, SERIES_SCAN_LIMIT),
      Math.max(limit * 3, 12),
      input.signal,
    );

    const usable = candidates.filter((item) => !exclude.has(item.id));

    if (usable.length === 0) {
      return [];
    }

    const engine = new RecommendationEngine();
    const seedSignal = {
      ...seedToTasteSignal(input.seed),
      favorite: true,
      ratedAt: new Date().toISOString(),
    };
    const tasteSignals: RatedTasteSignal[] = [
      seedSignal,
      ...(input.tasteSignals ?? []),
    ];
    const profile = engine.buildTasteProfile(tasteSignals, {
      favorites: [
        seedSignal,
        ...tasteSignals.filter((item) => item.favorite && item.comicId !== seedSignal.comicId),
      ],
    });

    return engine
      .rankSimilarToFavorites(
        usable.map((item) => ({ ...toCandidate(item), result: item })),
        profile,
        { includeExploration: true },
      )
      .slice(0, limit)
      .map((entry) => entry.candidate.result);
  } catch (error) {
    throw toSearchError(error);
  }
}

export const ComicSearchService = {
  search: searchComics,
  getDetails: getComicDetails,
  findSimilar: findSimilarComics,
  toComic,
};
