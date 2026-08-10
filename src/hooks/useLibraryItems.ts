import { useCallback, useEffect, useMemo, useState } from "react";
import { rebuildPreferencesFromTaste } from "@/services/preferenceService";
import { libraryItemToTasteSignal } from "@/services/recommendation/RecommendationEngine";
import {
  getLibraryItems,
  removeLibraryItem,
  updateLibraryRating,
  updateLibraryStatus,
  upsertLibraryItem,
} from "@/services/storageService";
import type { RatedTasteSignal } from "@/types/recommendation-engine";
import type { Comic } from "@/types/comic";
import type { HistoryItem } from "@/types/history";
import type { RecommendationResult } from "@/types/recommendation";
import type { ComicPublisher } from "@/types/publisher";
import {
  filterLibraryByTab,
  type LibraryItem,
  type LibraryStatus,
  type LibraryTab,
  type UserRating,
} from "@/types/library";

interface MarkFromRecommendationInput {
  recommendation: RecommendationResult;
  publisher: ComicPublisher;
  genreName: string;
  status?: LibraryStatus;
  favorite?: boolean;
}

interface UseLibraryItemsResult {
  items: LibraryItem[];
  loading: boolean;
  error: string | null;
  tab: LibraryTab;
  filteredItems: LibraryItem[];
  libraryKeys: ReadonlySet<string>;
  completedCount: number;
  favoritesCount: number;
  rejectedCount: number;
  setTab: (tab: LibraryTab) => void;
  refresh: () => Promise<void>;
  isInLibrary: (comicId: string) => boolean;
  isCompleted: (comicId: string) => boolean;
  isRejected: (comicId: string) => boolean;
  addHistoryItem: (
    item: HistoryItem,
    status?: LibraryStatus,
  ) => Promise<{ added: boolean; item: LibraryItem | null }>;
  addRecommendation: (
    input: MarkFromRecommendationInput,
  ) => Promise<{ added: boolean; item: LibraryItem | null }>;
  addComic: (
    comic: Comic,
    status?: LibraryStatus,
    favorite?: boolean,
  ) => Promise<{ added: boolean; item: LibraryItem | null }>;
  setStatus: (comicId: string, status: LibraryStatus) => Promise<void>;
  setUserRating: (comicId: string, userRating: UserRating) => Promise<void>;
  setFavorite: (comicId: string, favorite: boolean) => Promise<void>;
  removeItem: (comicId: string) => Promise<void>;
}

function normalizeStatus(status: string): LibraryStatus {
  if (status === "abandoned" || status === "rejected") {
    return "rejected";
  }

  if (
    status === "completed" ||
    status === "reading" ||
    status === "wishlist"
  ) {
    return status;
  }

  return "wishlist";
}

function normalizeLibraryItem(item: LibraryItem): LibraryItem {
  return {
    ...item,
    status: normalizeStatus(item.status),
  };
}

function toComicFromRecommendation(
  recommendation: RecommendationResult,
  publisher: ComicPublisher,
  genreName: string,
): Comic {
  return {
    id: recommendation.id,
    title: recommendation.title,
    description: recommendation.description,
    coverUrl: recommendation.coverUrl,
    publisher: publisher.name,
    publisherId: publisher.id,
    genres:
      recommendation.genres.length > 0
        ? recommendation.genres
        : [genreName],
    type: recommendation.type,
    ...(recommendation.releaseYear !== undefined
      ? { releaseYear: recommendation.releaseYear }
      : {}),
    ...(recommendation.pageCount !== undefined
      ? { pageCount: recommendation.pageCount }
      : {}),
    ...(recommendation.communityRating !== undefined
      ? { communityRating: recommendation.communityRating }
      : {}),
  };
}

function toLibraryItem(
  comic: Comic,
  status: LibraryStatus,
  previous?: LibraryItem,
  favorite?: boolean,
): LibraryItem {
  const now = new Date().toISOString();

  return {
    comic,
    status,
    userRating: previous?.userRating ?? null,
    favorite: favorite ?? previous?.favorite ?? false,
    addedAt: previous?.addedAt ?? now,
    updatedAt: now,
  };
}

export function useLibraryItems(): UseLibraryItemsResult {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<LibraryTab>("completed");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const next = (await getLibraryItems()).map(normalizeLibraryItem);
      setItems(next);
    } catch {
      setError("Não foi possível carregar a biblioteca.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const libraryKeys = useMemo(
    () => new Set(items.map((item) => item.comic.id)),
    [items],
  );

  const filteredItems = useMemo(
    () => filterLibraryByTab(items, tab),
    [items, tab],
  );

  const completedCount = useMemo(
    () => items.filter((item) => item.status === "completed").length,
    [items],
  );

  const favoritesCount = useMemo(
    () => items.filter((item) => item.favorite).length,
    [items],
  );

  const rejectedCount = useMemo(
    () => items.filter((item) => item.status === "rejected").length,
    [items],
  );

  const isInLibrary = useCallback(
    (comicId: string) => libraryKeys.has(comicId),
    [libraryKeys],
  );

  const isCompleted = useCallback(
    (comicId: string) =>
      items.some(
        (item) => item.comic.id === comicId && item.status === "completed",
      ),
    [items],
  );

  const isRejected = useCallback(
    (comicId: string) =>
      items.some(
        (item) => item.comic.id === comicId && item.status === "rejected",
      ),
    [items],
  );

  const persistItem = useCallback(async (item: LibraryItem) => {
    try {
      const result = await upsertLibraryItem(normalizeLibraryItem(item));
      const normalized = result.items.map(normalizeLibraryItem);
      setItems(normalized);
      return {
        added: result.added,
        item:
          normalized.find((entry) => entry.comic.id === item.comic.id) ??
          normalizeLibraryItem(item),
      };
    } catch {
      setError("Não foi possível atualizar a biblioteca.");
      return { added: false, item: null };
    }
  }, []);

  const addComic = useCallback(
    async (
      comic: Comic,
      status: LibraryStatus = "wishlist",
      favorite?: boolean,
    ) => {
      const previous = items.find((item) => item.comic.id === comic.id);
      const next = toLibraryItem(
        comic,
        normalizeStatus(status),
        previous,
        favorite,
      );
      return persistItem(next);
    },
    [items, persistItem],
  );

  const addHistoryItem = useCallback(
    async (item: HistoryItem, status: LibraryStatus = "wishlist") => {
      const comic: Comic = {
        id: item.id,
        title: item.title,
        description: item.description,
        coverUrl: item.coverUrl,
        publisher: item.publisher,
        publisherId: item.publisherId,
        genres: [item.genre],
        type: item.type,
        ...(item.rating !== undefined ? { communityRating: item.rating } : {}),
      };

      return addComic(comic, status);
    },
    [addComic],
  );

  const addRecommendation = useCallback(
    async (input: MarkFromRecommendationInput) => {
      const comic = toComicFromRecommendation(
        input.recommendation,
        input.publisher,
        input.genreName,
      );
      return addComic(
        comic,
        input.status ?? "wishlist",
        input.favorite,
      );
    },
    [addComic],
  );

  const setStatus = useCallback(async (comicId: string, status: LibraryStatus) => {
    try {
      const next = (await updateLibraryStatus(
        comicId,
        normalizeStatus(status),
      )).map(normalizeLibraryItem);
      setItems(next);
    } catch {
      setError("Não foi possível atualizar o status.");
    }
  }, []);

  const setUserRating = useCallback(
    async (comicId: string, userRating: UserRating) => {
      try {
        const next = (await updateLibraryRating(comicId, userRating)).map(
          normalizeLibraryItem,
        );
        const updated = next.find((item) => item.comic.id === comicId);

        if (!updated || updated.userRating !== userRating) {
          setError("Não foi possível salvar a nota.");
          return;
        }

        setItems(next);

        const signals = next
          .map((item) => libraryItemToTasteSignal(item))
          .filter((item): item is RatedTasteSignal => item !== null);

        await rebuildPreferencesFromTaste(signals);
      } catch {
        setError("Não foi possível salvar a nota.");
      }
    },
    [],
  );

  const setFavorite = useCallback(
    async (comicId: string, favorite: boolean) => {
      const existing = items.find((item) => item.comic.id === comicId);

      if (!existing) {
        return;
      }

      await persistItem({
        ...existing,
        favorite,
        updatedAt: new Date().toISOString(),
      });
    },
    [items, persistItem],
  );

  const removeItem = useCallback(async (comicId: string) => {
    try {
      const next = (await removeLibraryItem(comicId)).map(normalizeLibraryItem);
      setItems(next);
    } catch {
      setError("Não foi possível remover o item.");
    }
  }, []);

  return useMemo(
    () => ({
      items,
      loading,
      error,
      tab,
      filteredItems,
      libraryKeys,
      completedCount,
      favoritesCount,
      rejectedCount,
      setTab,
      refresh,
      isInLibrary,
      isCompleted,
      isRejected,
      addHistoryItem,
      addRecommendation,
      addComic,
      setStatus,
      setUserRating,
      setFavorite,
      removeItem,
    }),
    [
      items,
      loading,
      error,
      tab,
      filteredItems,
      libraryKeys,
      completedCount,
      favoritesCount,
      rejectedCount,
      refresh,
      isInLibrary,
      isCompleted,
      isRejected,
      addHistoryItem,
      addRecommendation,
      addComic,
      setStatus,
      setUserRating,
      setFavorite,
      removeItem,
    ],
  );
}
