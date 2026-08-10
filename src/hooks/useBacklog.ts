import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BacklogService,
  countBacklogByStatus,
  getBacklogView,
} from "@/services/backlog/backlogService";
import type {
  BacklogComic,
  BacklogSortDirection,
  BacklogSortField,
  BacklogStatusCounts,
  BacklogStatusFilter,
  ReadingStatus,
} from "@/types/backlog";
import type { Comic } from "@/types/comic";
import type { UserRating } from "@/types/library";

interface UseBacklogParams {
  ratingsByComicId?: ReadonlyMap<string, UserRating | null>;
}

interface UseBacklogResult {
  items: BacklogComic[];
  filteredItems: BacklogComic[];
  counts: BacklogStatusCounts;
  loading: boolean;
  error: string | null;
  statusFilter: BacklogStatusFilter;
  sortField: BacklogSortField;
  sortDirection: BacklogSortDirection;
  setStatusFilter: (filter: BacklogStatusFilter) => void;
  setSortField: (field: BacklogSortField) => void;
  setSortDirection: (direction: BacklogSortDirection) => void;
  refresh: () => Promise<void>;
  addComic: (
    comic: Comic,
    status?: ReadingStatus,
  ) => Promise<BacklogComic | null>;
  setStatus: (comicId: string, status: ReadingStatus) => Promise<void>;
  removeComic: (comicId: string) => Promise<void>;
  isInBacklog: (comicId: string) => boolean;
}

export function useBacklog(params: UseBacklogParams = {}): UseBacklogResult {
  const [items, setItems] = useState<BacklogComic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<BacklogStatusFilter>("all");
  const [sortField, setSortField] = useState<BacklogSortField>("addedAt");
  const [sortDirection, setSortDirection] =
    useState<BacklogSortDirection>("desc");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const next = await BacklogService.getBacklogItems();
      setItems(next);
    } catch {
      setError("Não foi possível carregar o backlog.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const counts = useMemo(() => countBacklogByStatus(items), [items]);

  const filteredItems = useMemo(
    () =>
      getBacklogView(items, {
        statusFilter,
        sort: { field: sortField, direction: sortDirection },
        ratingsByComicId: params.ratingsByComicId ?? new Map(),
      }),
    [
      items,
      statusFilter,
      sortField,
      sortDirection,
      params.ratingsByComicId,
    ],
  );

  const addComic = useCallback(
    async (comic: Comic, status: ReadingStatus = "wishlist") => {
      setError(null);

      try {
        const result = await BacklogService.upsertBacklogComic({
          comic,
          status,
        });
        setItems(result.items);
        return result.item;
      } catch {
        setError("Não foi possível adicionar ao backlog.");
        return null;
      }
    },
    [],
  );

  const setStatus = useCallback(
    async (comicId: string, status: ReadingStatus) => {
      setError(null);

      try {
        const next = await BacklogService.setBacklogStatus(comicId, status);
        setItems(next);
      } catch {
        setError("Não foi possível atualizar o status.");
      }
    },
    [],
  );

  const removeComic = useCallback(async (comicId: string) => {
    setError(null);

    try {
      const next = await BacklogService.deleteBacklogItem(comicId);
      setItems(next);
    } catch {
      setError("Não foi possível remover do backlog.");
    }
  }, []);

  const isInBacklog = useCallback(
    (comicId: string) => items.some((item) => item.comic.id === comicId),
    [items],
  );

  return useMemo(
    () => ({
      items,
      filteredItems,
      counts,
      loading,
      error,
      statusFilter,
      sortField,
      sortDirection,
      setStatusFilter,
      setSortField,
      setSortDirection,
      refresh,
      addComic,
      setStatus,
      removeComic,
      isInBacklog,
    }),
    [
      items,
      filteredItems,
      counts,
      loading,
      error,
      statusFilter,
      sortField,
      sortDirection,
      refresh,
      addComic,
      setStatus,
      removeComic,
      isInBacklog,
    ],
  );
}
