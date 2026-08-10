import { useEffect, useMemo, useRef, useState } from "react";
import { getFriendlyErrorMessage } from "@/lib/errors";
import {
  getRandomRecommendation,
  RecommendationServiceError,
  type GetRecommendationInput,
  type RecommendationSearchMode,
} from "@/services/recommendationService";
import type { ComicTypeOption } from "@/types/comic-type";
import { isSurpriseGenre, type GenreSelection } from "@/types/genre";
import type { ComicPublisher } from "@/types/publisher";
import type { RecommendationResult } from "@/types/recommendation";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

const MAX_EXCLUDE_HISTORY = 24;

interface UseRecommendationParams {
  publisher: ComicPublisher;
  comicType: ComicTypeOption;
  selectedGenre: GenreSelection;
  excludeReadComics: boolean;
  completedIds: ReadonlySet<string>;
  recentIds?: ReadonlySet<string>;
  dislikedIds?: ReadonlySet<string>;
  considerPreferences?: boolean;
  tasteSignals?: readonly RatedTasteSignal[];
}

interface UseRecommendationResult {
  loading: boolean;
  error: string | null;
  errorCode: string | null;
  result: RecommendationResult | null;
  selectedGenre: GenreSelection;
  isSurpriseMode: boolean;
  isAllCompleted: boolean;
  shuffle: () => Promise<RecommendationResult | null>;
  retry: () => Promise<RecommendationResult | null>;
  searchMoreOptions: () => Promise<RecommendationResult | null>;
  allowCompletedOnce: () => Promise<RecommendationResult | null>;
}

function resolveError(error: unknown): { message: string; code: string | null } {
  if (error instanceof RecommendationServiceError) {
    return {
      message: getFriendlyErrorMessage(error.code, error.message),
      code: error.code ?? null,
    };
  }

  if (error instanceof Error) {
    return {
      message: getFriendlyErrorMessage(undefined, error.message),
      code: null,
    };
  }

  return {
    message: getFriendlyErrorMessage("UNKNOWN"),
    code: "UNKNOWN",
  };
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }

  if (error instanceof Error && error.name === "CanceledError") {
    return true;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ERR_CANCELED"
  ) {
    return true;
  }

  return false;
}

export function useRecommendation({
  publisher,
  comicType,
  selectedGenre,
  excludeReadComics,
  completedIds,
  recentIds,
  dislikedIds,
  considerPreferences = false,
  tasteSignals = [],
}: UseRecommendationParams): UseRecommendationResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendationResult | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const excludeHistoryRef = useRef<string[]>([]);
  const resultRef = useRef<RecommendationResult | null>(null);
  const publisherRef = useRef(publisher);
  const comicTypeRef = useRef(comicType);
  const genreRef = useRef(selectedGenre);
  const excludeReadComicsRef = useRef(excludeReadComics);
  const completedIdsRef = useRef(completedIds);
  const recentIdsRef = useRef(recentIds ?? new Set<string>());
  const dislikedIdsRef = useRef(dislikedIds ?? new Set<string>());
  const considerPreferencesRef = useRef(considerPreferences);
  const tasteSignalsRef = useRef(tasteSignals);

  publisherRef.current = publisher;
  comicTypeRef.current = comicType;
  genreRef.current = selectedGenre;
  excludeReadComicsRef.current = excludeReadComics;
  completedIdsRef.current = completedIds;
  recentIdsRef.current = recentIds ?? new Set<string>();
  dislikedIdsRef.current = dislikedIds ?? new Set<string>();
  considerPreferencesRef.current = considerPreferences;
  tasteSignalsRef.current = tasteSignals;
  resultRef.current = result;

  const completedIdsKey = useMemo(
    () => Array.from(completedIds).sort().join(","),
    [completedIds],
  );
  const dislikedIdsKey = useMemo(
    () => Array.from(dislikedIds ?? []).sort().join(","),
    [dislikedIds],
  );
  const tasteSignalsKey = useMemo(
    () =>
      tasteSignals
        .map(
          (item) =>
            `${item.comicId}:${String(item.rating)}:${item.publisherId}:${item.type}:${item.genres.join(",")}`,
        )
        .join("|"),
    [tasteSignals],
  );

  async function load(options: {
    excludeIds: readonly string[];
    searchMode?: RecommendationSearchMode;
    allowReadOverride?: boolean;
    clearResult?: boolean;
  }): Promise<RecommendationResult | null> {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    setLoading(true);
    setError(null);
    setErrorCode(null);

    if (options.clearResult) {
      setResult(null);
    }

    const mergedExclude = Array.from(
      new Set([...options.excludeIds, ...recentIdsRef.current]),
    );

    const input: GetRecommendationInput = {
      publisher: publisherRef.current,
      comicType: comicTypeRef.current,
      selectedGenre: genreRef.current,
      signal: controller.signal,
      excludeReadComics: excludeReadComicsRef.current,
      completedIds: completedIdsRef.current,
      dislikedIds: dislikedIdsRef.current,
      considerPreferences: considerPreferencesRef.current,
      ...(considerPreferencesRef.current && tasteSignalsRef.current.length > 0
        ? { tasteSignals: tasteSignalsRef.current }
        : {}),
      ...(mergedExclude.length > 0 ? { excludeIds: mergedExclude } : {}),
      ...(options.searchMode ? { searchMode: options.searchMode } : {}),
      ...(options.allowReadOverride ? { allowReadOverride: true } : {}),
    };

    try {
      const recommendation = await getRandomRecommendation(input);

      if (requestId !== requestIdRef.current) {
        return null;
      }

      setResult(recommendation);
      return recommendation;
    } catch (caughtError) {
      if (
        controller.signal.aborted ||
        isAbortError(caughtError) ||
        requestId !== requestIdRef.current
      ) {
        return null;
      }

      const resolved = resolveError(caughtError);
      setError(resolved.message);
      setErrorCode(resolved.code);
      setResult(null);
      return null;
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    excludeHistoryRef.current = [];
    void loadRef.current({ excludeIds: [], clearResult: true });

    return () => {
      abortRef.current?.abort();
    };
  }, [
    publisher.id,
    comicType.id,
    selectedGenre.id,
    excludeReadComics,
    completedIdsKey,
    dislikedIdsKey,
    considerPreferences,
    tasteSignalsKey,
  ]);

  async function shuffle(): Promise<RecommendationResult | null> {
    const currentId = resultRef.current?.id;
    const nextExclude =
      currentId === undefined
        ? excludeHistoryRef.current
        : [...excludeHistoryRef.current, currentId].slice(-MAX_EXCLUDE_HISTORY);

    excludeHistoryRef.current = nextExclude;
    return loadRef.current({ excludeIds: nextExclude });
  }

  async function retry(): Promise<RecommendationResult | null> {
    return loadRef.current({
      excludeIds: excludeHistoryRef.current,
      clearResult: true,
    });
  }

  async function searchMoreOptions(): Promise<RecommendationResult | null> {
    return loadRef.current({
      excludeIds: excludeHistoryRef.current,
      searchMode: "expand",
      clearResult: true,
    });
  }

  async function allowCompletedOnce(): Promise<RecommendationResult | null> {
    return loadRef.current({
      excludeIds: excludeHistoryRef.current,
      allowReadOverride: true,
      clearResult: true,
    });
  }

  return {
    loading,
    error,
    errorCode,
    result,
    selectedGenre,
    isSurpriseMode: isSurpriseGenre(selectedGenre),
    isAllCompleted: errorCode === "ALL_COMPLETED",
    shuffle,
    retry,
    searchMoreOptions,
    allowCompletedOnce,
  };
}
