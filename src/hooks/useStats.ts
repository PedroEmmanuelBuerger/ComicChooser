import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getUnlockedAchievements,
  saveStatsSnapshot,
  saveUnlockedAchievements,
} from "@/services/profileService";
import {
  computeLibraryStats,
  evaluateAchievements,
  toPersistedStatsSnapshot,
} from "@/services/statsService";
import type { BacklogComic } from "@/types/backlog";
import type { HistoryItem } from "@/types/history";
import type { LibraryItem } from "@/types/library";
import type {
  AchievementProgress,
  LibraryStats,
  UnlockedAchievement,
} from "@/types/stats";

interface UseStatsParams {
  history: readonly HistoryItem[];
  library: readonly LibraryItem[];
  backlog?: readonly BacklogComic[];
  enabled?: boolean;
}

interface UseStatsResult {
  stats: LibraryStats | null;
  achievements: AchievementProgress[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

function emptyStats(): LibraryStats {
  return computeLibraryStats([], [], []);
}

export function useStats({
  history,
  library,
  backlog = [],
  enabled = true,
}: UseStatsParams): UseStatsResult {
  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [achievements, setAchievements] = useState<AchievementProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const historyKey = useMemo(
    () =>
      history
        .map(
          (item) =>
            `${item.id}:${item.recommendedAt}:${item.publisherId}:${item.genre}`,
        )
        .join("|"),
    [history],
  );

  const libraryKey = useMemo(
    () =>
      library
        .map(
          (item) =>
            `${item.comic.id}:${item.status}:${String(item.userRating)}:${item.favorite ? "1" : "0"}:${item.updatedAt}`,
        )
        .join("|"),
    [library],
  );

  const backlogKey = useMemo(
    () =>
      backlog
        .map(
          (item) =>
            `${item.comic.id}:${item.status}:${item.addedAt}:${item.updatedAt}`,
        )
        .join("|"),
    [backlog],
  );

  const refresh = useCallback(async () => {
    if (!enabled) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setError(null);

    try {
      const previousAchievements = await getUnlockedAchievements();

      if (requestIdRef.current !== requestId) {
        return;
      }

      const nextStats = computeLibraryStats(history, library, backlog);
      const progress = evaluateAchievements(
        history,
        library,
        previousAchievements,
      );
      const mergedAchievements: UnlockedAchievement[] = progress
        .filter((item) => item.unlocked)
        .map((item) => ({
          id: item.definition.id,
          unlockedAt: item.unlockedAt ?? new Date().toISOString(),
        }));

      await Promise.all([
        saveUnlockedAchievements(mergedAchievements),
        saveStatsSnapshot(toPersistedStatsSnapshot(nextStats)),
      ]);

      if (requestIdRef.current !== requestId) {
        return;
      }

      setStats(nextStats);
      setAchievements(progress);
    } catch {
      if (requestIdRef.current === requestId) {
        setError("Não foi possível calcular as estatísticas.");
        setStats(emptyStats());
      }
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [enabled, history, library, backlog]);

  useEffect(() => {
    void refresh();

    return () => {
      requestIdRef.current += 1;
    };
  }, [refresh, historyKey, libraryKey, backlogKey]);

  return useMemo(
    () => ({
      stats,
      achievements,
      loading,
      error,
      refresh,
    }),
    [stats, achievements, loading, error, refresh],
  );
}
