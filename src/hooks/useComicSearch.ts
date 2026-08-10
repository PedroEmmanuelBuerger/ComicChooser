import { useEffect, useMemo, useRef, useState } from "react";
import { getFriendlyErrorMessage } from "@/lib/errors";
import {
  ComicSearchServiceError,
  findSimilarComics,
  searchComics,
} from "@/services/comicSearchService";
import type {
  ComicSearchMode,
  SearchComicResult,
} from "@/types/comic-search";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}

interface UseComicSearchParams {
  tasteSignals?: readonly RatedTasteSignal[];
  excludeIds?: ReadonlySet<string>;
}

interface UseComicSearchResult {
  mode: ComicSearchMode;
  query: string;
  debouncedQuery: string;
  results: SearchComicResult[];
  similar: SearchComicResult[];
  similarSeed: SearchComicResult | null;
  loading: boolean;
  similarLoading: boolean;
  error: string | null;
  setMode: (mode: ComicSearchMode) => void;
  setQuery: (query: string) => void;
  recommendSimilar: (seed: SearchComicResult) => Promise<void>;
  clearSimilar: () => void;
}

export function useComicSearch(
  params: UseComicSearchParams = {},
): UseComicSearchResult {
  const [mode, setMode] = useState<ComicSearchMode>("title");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchComicResult[]>([]);
  const [similar, setSimilar] = useState<SearchComicResult[]>([]);
  const [similarSeed, setSimilarSeed] = useState<SearchComicResult | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 450);
  const abortRef = useRef<AbortController | null>(null);
  const similarAbortRef = useRef<AbortController | null>(null);
  const tasteSignalsRef = useRef(params.tasteSignals ?? []);
  const excludeIdsRef = useRef(params.excludeIds ?? new Set<string>());

  tasteSignalsRef.current = params.tasteSignals ?? [];
  excludeIdsRef.current = params.excludeIds ?? new Set<string>();

  useEffect(() => {
    abortRef.current?.abort();

    const trimmed = debouncedQuery.trim();

    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    void searchComics({
      mode,
      query: trimmed,
      signal: controller.signal,
    })
      .then((items) => {
        if (!controller.signal.aborted) {
          setResults(items);
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        const code =
          caught instanceof ComicSearchServiceError ? caught.code : undefined;
        setError(getFriendlyErrorMessage(code, "Não foi possível buscar agora."));
        setResults([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [mode, debouncedQuery]);

  async function recommendSimilar(seed: SearchComicResult): Promise<void> {
    similarAbortRef.current?.abort();
    const controller = new AbortController();
    similarAbortRef.current = controller;
    setSimilarSeed(seed);
    setSimilarLoading(true);
    setError(null);

    try {
      const items = await findSimilarComics({
        seed,
        excludeIds: excludeIdsRef.current,
        tasteSignals: tasteSignalsRef.current,
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        setSimilar(items);
      }
    } catch (caught) {
      if (controller.signal.aborted) {
        return;
      }

      const code =
        caught instanceof ComicSearchServiceError ? caught.code : undefined;
      setError(
        getFriendlyErrorMessage(
          code,
          "Não foi possível buscar recomendações semelhantes.",
        ),
      );
      setSimilar([]);
    } finally {
      if (!controller.signal.aborted) {
        setSimilarLoading(false);
      }
    }
  }

  function clearSimilar(): void {
    similarAbortRef.current?.abort();
    setSimilar([]);
    setSimilarSeed(null);
    setSimilarLoading(false);
  }

  return useMemo(
    () => ({
      mode,
      query,
      debouncedQuery,
      results,
      similar,
      similarSeed,
      loading,
      similarLoading,
      error,
      setMode,
      setQuery,
      recommendSimilar,
      clearSimilar,
    }),
    [
      mode,
      query,
      debouncedQuery,
      results,
      similar,
      similarSeed,
      loading,
      similarLoading,
      error,
    ],
  );
}
