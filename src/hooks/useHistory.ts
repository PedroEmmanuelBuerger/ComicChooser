import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addRecommendationToHistory,
  getRecommendationHistory,
} from "@/services/storageService";
import type {
  HistoryGenreFilter,
  HistoryItem,
  HistoryPublisherFilter,
} from "@/types/history";
import {
  collectHistoryGenres,
  collectHistoryPublishers,
  filterHistoryItems,
} from "@/types/history";
import type { RecommendationResult } from "@/types/recommendation";
import type { ComicPublisher } from "@/types/publisher";

interface UseHistoryResult {
  items: HistoryItem[];
  loading: boolean;
  error: string | null;
  publisherFilter: HistoryPublisherFilter;
  genreFilter: HistoryGenreFilter;
  availablePublishers: ReturnType<typeof collectHistoryPublishers>;
  availableGenres: string[];
  filteredItems: HistoryItem[];
  setPublisherFilter: (filter: HistoryPublisherFilter) => void;
  setGenreFilter: (filter: HistoryGenreFilter) => void;
  refresh: () => Promise<void>;
  recordRecommendation: (
    recommendation: RecommendationResult,
    publisher: ComicPublisher,
    genreName: string,
  ) => Promise<void>;
}

export function useHistory(): UseHistoryResult {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [publisherFilter, setPublisherFilter] =
    useState<HistoryPublisherFilter>("all");
  const [genreFilter, setGenreFilter] = useState<HistoryGenreFilter>("all");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const history = await getRecommendationHistory();
      setItems(history);
    } catch {
      setError("Não foi possível carregar o histórico.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const recordRecommendation = useCallback(
    async (
      recommendation: RecommendationResult,
      publisher: ComicPublisher,
      genreName: string,
    ) => {
      const item: HistoryItem = {
        id: recommendation.id,
        title: recommendation.title,
        description: recommendation.description,
        coverUrl: recommendation.coverUrl,
        publisher: publisher.name,
        publisherId: publisher.id,
        type: recommendation.type,
        genre: genreName,
        recommendedAt: new Date().toISOString(),
        ...(recommendation.communityRating !== undefined
          ? { rating: recommendation.communityRating }
          : {}),
      };

      try {
        const next = await addRecommendationToHistory(item);
        setItems(next);
      } catch {
        setError("Não foi possível salvar no histórico.");
      }
    },
    [],
  );

  const availablePublishers = useMemo(
    () => collectHistoryPublishers(items),
    [items],
  );

  const availableGenres = useMemo(() => collectHistoryGenres(items), [items]);

  const filteredItems = useMemo(
    () => filterHistoryItems(items, publisherFilter, genreFilter),
    [items, publisherFilter, genreFilter],
  );

  return useMemo(
    () => ({
      items,
      loading,
      error,
      publisherFilter,
      genreFilter,
      availablePublishers,
      availableGenres,
      filteredItems,
      setPublisherFilter,
      setGenreFilter,
      refresh,
      recordRecommendation,
    }),
    [
      items,
      loading,
      error,
      publisherFilter,
      genreFilter,
      availablePublishers,
      availableGenres,
      filteredItems,
      refresh,
      recordRecommendation,
    ],
  );
}
