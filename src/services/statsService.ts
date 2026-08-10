import { ACHIEVEMENT_DEFINITIONS } from "@/data/achievements";
import { backlogToTasteSignals } from "@/services/backlog/backlogService";
import { computeBacklogStats } from "@/services/backlog/backlogStats";
import {
  RecommendationEngine,
  favoritesFromLibrary,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";
import type { BacklogComic } from "@/types/backlog";
import type { HistoryItem } from "@/types/history";
import type { LibraryItem } from "@/types/library";
import type { PublisherId } from "@/types/publisher";
import type { RatedTasteSignal } from "@/types/recommendation-engine";
import type {
  AchievementProgress,
  CountShare,
  LibraryStats,
  MonthlyActivityPoint,
  PersistedStatsSnapshot,
  PublisherShare,
  RatingDistributionPoint,
  RatingStats,
  UnlockedAchievement,
} from "@/types/stats";

const MONTH_LABELS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

const RATING_STEPS = Array.from({ length: 10 }, (_, index) => (index + 1) / 2);

function percentage(count: number, total: number): number {
  if (total <= 0) {
    return 0;
  }

  return Math.round((count / total) * 1000) / 10;
}

function toShares(counts: Map<string, number>, total: number): CountShare[] {
  return Array.from(counts.entries())
    .map(([label, count]) => ({
      label,
      count,
      percentage: percentage(count, total),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
}

function computeRatingStats(items: readonly LibraryItem[]): RatingStats {
  const rated = items.filter((item) => item.userRating !== null);

  if (rated.length === 0) {
    return {
      ratedCount: 0,
      averageRating: null,
      highestRating: null,
      lowestRating: null,
    };
  }

  const values = rated.map((item) => item.userRating as number);
  const sum = values.reduce((acc, value) => acc + value, 0);

  return {
    ratedCount: rated.length,
    averageRating: Math.round((sum / rated.length) * 10) / 10,
    highestRating: Math.max(...values),
    lowestRating: Math.min(...values),
  };
}

function computeTopGenres(items: readonly LibraryItem[]): CountShare[] {
  const counts = new Map<string, number>();

  for (const item of items) {
    const genres =
      item.comic.genres.length > 0 ? item.comic.genres : ["Sem gênero"];

    for (const genre of genres) {
      const label = genre.trim() || "Sem gênero";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }

  return toShares(counts, items.length).slice(0, 5);
}

function computePublishers(items: readonly LibraryItem[]): PublisherShare[] {
  const counts = new Map<
    string,
    { publisherId: PublisherId; count: number }
  >();

  for (const item of items) {
    const label = item.comic.publisher.trim() || "Desconhecida";
    const current = counts.get(label);
    counts.set(label, {
      publisherId: item.comic.publisherId,
      count: (current?.count ?? 0) + 1,
    });
  }

  return Array.from(counts.entries())
    .map(([label, value]) => ({
      label,
      publisherId: value.publisherId,
      count: value.count,
      percentage: percentage(value.count, items.length),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
}

function computeHistoryPublishers(
  history: readonly HistoryItem[],
): PublisherShare[] {
  const counts = new Map<
    string,
    { publisherId: PublisherId; count: number }
  >();

  for (const item of history) {
    const label = item.publisher.trim() || "Desconhecida";
    const current = counts.get(label);
    counts.set(label, {
      publisherId: item.publisherId,
      count: (current?.count ?? 0) + 1,
    });
  }

  return Array.from(counts.entries())
    .map(([label, value]) => ({
      label,
      publisherId: value.publisherId,
      count: value.count,
      percentage: percentage(value.count, history.length),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"));
}

function computeHistoryGenres(history: readonly HistoryItem[]): CountShare[] {
  const counts = new Map<string, number>();

  for (const item of history) {
    const genre = item.genre.trim() || "Sem gênero";
    counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }

  return toShares(counts, history.length).slice(0, 5);
}

function computeMonthlyActivity(
  history: readonly HistoryItem[],
  library: readonly LibraryItem[],
): MonthlyActivityPoint[] {
  const now = new Date();
  const points: MonthlyActivityPoint[] = [];

  for (let offset = 11; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const monthIndex = date.getMonth();
    const monthLabel = MONTH_LABELS[monthIndex] ?? "Mês";
    const key = `${String(date.getFullYear())}-${String(monthIndex + 1).padStart(2, "0")}`;
    const label = `${monthLabel.slice(0, 3)} ${String(date.getFullYear())}`;
    points.push({ key, label, count: 0 });
  }

  const indexByKey = new Map(points.map((point, index) => [point.key, index]));

  function bump(iso: string): void {
    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) {
      return;
    }

    const key = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const index = indexByKey.get(key);
    const point = index === undefined ? undefined : points[index];

    if (point) {
      point.count += 1;
    }
  }

  for (const item of history) {
    bump(item.recommendedAt);
  }

  for (const item of library) {
    if (item.status === "completed") {
      bump(item.updatedAt);
    }
  }

  return points;
}

function computeRatingDistribution(
  items: readonly LibraryItem[],
): RatingDistributionPoint[] {
  const counts = new Map<string, number>();

  for (const step of RATING_STEPS) {
    counts.set(step.toFixed(1), 0);
  }

  for (const item of items) {
    if (item.userRating === null) {
      continue;
    }

    const key = item.userRating.toFixed(1);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return RATING_STEPS.map((step) => {
    const rating = step.toFixed(1);
    return {
      rating,
      count: counts.get(rating) ?? 0,
    };
  });
}

function computeTopRated(items: readonly LibraryItem[]): LibraryItem[] {
  return [...items]
    .filter((item) => item.userRating !== null)
    .sort((a, b) => {
      const ratingDiff = (b.userRating ?? 0) - (a.userRating ?? 0);

      if (ratingDiff !== 0) {
        return ratingDiff;
      }

      return (
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    })
    .slice(0, 10);
}

function computeTopFavorites(items: readonly LibraryItem[]): LibraryItem[] {
  return [...items]
    .filter((item) => item.favorite)
    .sort((a, b) => {
      const ratingDiff = (b.userRating ?? 0) - (a.userRating ?? 0);

      if (ratingDiff !== 0) {
        return ratingDiff;
      }

      return (
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    })
    .slice(0, 5);
}

function computeInsights(
  stats: Omit<LibraryStats, "insights" | "computedAt">,
): string[] {
  const insights: string[] = [];

  insights.push(
    `Score global: ${String(stats.globalScore.value)} · ${stats.globalScore.label}`,
  );

  if (stats.isColdStart) {
    insights.push(
      stats.coldStartMode === "explore"
        ? "Perfil em cold start: priorizando descoberta."
        : "Perfil em calibração: notas recentes já influenciam as sugestões.",
    );
  }

  if (stats.favoriteGenre) {
    insights.push(`Seu gênero favorito é ${stats.favoriteGenre.label}.`);
  }

  if (stats.favoritePublisher) {
    insights.push(`Sua editora favorita é ${stats.favoritePublisher.label}.`);
  }

  if (stats.favoriteComics > 0) {
    insights.push(
      `${String(stats.favoriteComics)} favorito(s) ajudam a recomendar semelhantes.`,
    );
  }

  if (stats.backlog.totalBacklog > 0) {
    insights.push(
      `Backlog com ${String(stats.backlog.totalBacklog)} HQ(s)${
        stats.backlog.completionRate !== null
          ? ` · taxa de conclusão ${String(stats.backlog.completionRate)}%`
          : ""
      }.`,
    );
  }

  if (stats.ratings.averageRating !== null) {
    if (stats.ratings.averageRating >= 4) {
      insights.push("Você costuma dar notas altas.");
    } else if (stats.ratings.averageRating <= 2.5) {
      insights.push("Você é exigente na hora de avaliar.");
    }
  }

  if (insights.length === 1 && stats.completedComics > 0) {
    insights.push(
      `Você já concluiu ${String(stats.completedComics)} leitura(s).`,
    );
  }

  if (insights.length === 1) {
    insights.push(
      "Continue recebendo recomendações e avaliando para montar seu perfil.",
    );
  }

  return insights.slice(0, 5);
}

export function computeLibraryStats(
  history: readonly HistoryItem[],
  library: readonly LibraryItem[],
  backlog: readonly BacklogComic[] = [],
): LibraryStats {
  const completed = library.filter((item) => item.status === "completed");
  const reading = library.filter((item) => item.status === "reading");
  const wishlist = library.filter((item) => item.status === "wishlist");
  const rejected = library.filter((item) => item.status === "rejected");
  const favoriteComics = library.filter((item) => item.favorite).length;
  const ratings = computeRatingStats(library);
  const libraryPublishers = computePublishers(completed.length > 0 ? completed : library);
  const historyPublishers = computeHistoryPublishers(history);
  const publishers =
    libraryPublishers.length > 0 ? libraryPublishers : historyPublishers;
  const libraryGenres = computeTopGenres(completed.length > 0 ? completed : library);
  const historyGenres = computeHistoryGenres(history);
  const topGenres = libraryGenres.length > 0 ? libraryGenres : historyGenres;
  const favoritePublisher = publishers[0] ?? null;
  const favoriteGenre = topGenres[0] ?? null;
  const monthlyActivity = computeMonthlyActivity(history, library);
  const ratingDistribution = computeRatingDistribution(library);
  const topRated = computeTopRated(library);
  const topFavorites = computeTopFavorites(library);
  const ratingsByComicId = new Map(
    library.map((item) => [item.comic.id, item.userRating] as const),
  );
  const librarySignals = library
    .map((item) => libraryItemToTasteSignal(item))
    .filter((item): item is RatedTasteSignal => item !== null);
  const tasteSignals = [
    ...librarySignals,
    ...backlogToTasteSignals(backlog, ratingsByComicId),
  ];
  const engine = new RecommendationEngine();
  const profile = engine.buildTasteProfile(tasteSignals, {
    favorites: favoritesFromLibrary(library),
  });
  const backlogStats = computeBacklogStats(backlog);

  const base = {
    totalRecommendations: history.length,
    totalLibrary: library.length,
    completedComics: completed.length,
    readingComics: reading.length,
    wishlistComics: wishlist.length,
    rejectedComics: rejected.length,
    favoriteComics,
    ratings,
    globalScore: profile.globalScore,
    coldStartMode: profile.coldStartMode,
    isColdStart: profile.isColdStart,
    favoritePublisher,
    favoriteGenre,
    topGenres,
    publishers,
    monthlyActivity,
    ratingDistribution,
    topRated,
    topFavorites,
    backlog: backlogStats,
  };

  return {
    ...base,
    insights: computeInsights(base),
    computedAt: new Date().toISOString(),
  };
}

export function toPersistedStatsSnapshot(
  stats: LibraryStats,
): PersistedStatsSnapshot {
  return {
    computedAt: stats.computedAt,
    totalRecommendations: stats.totalRecommendations,
    totalLibrary: stats.totalLibrary,
    completedComics: stats.completedComics,
    averageRating: stats.ratings.averageRating,
    ratedCount: stats.ratings.ratedCount,
    favoritePublisher: stats.favoritePublisher?.label ?? null,
    favoriteGenre: stats.favoriteGenre?.label ?? null,
    globalScore: stats.globalScore.value,
    favoriteComics: stats.favoriteComics,
    coldStartMode: stats.coldStartMode,
  };
}

export function evaluateAchievements(
  history: readonly HistoryItem[],
  library: readonly LibraryItem[],
  previouslyUnlocked: readonly UnlockedAchievement[],
): AchievementProgress[] {
  const unlockedMap = new Map(
    previouslyUnlocked.map((item) => [item.id, item.unlockedAt]),
  );
  const rated = library.filter((item) => item.userRating !== null).length;
  const completed = library.filter((item) => item.status === "completed").length;

  const progressById: Record<string, number> = {
    "first-comic": library.length,
    collector: library.length,
    critic: rated,
    explorer: history.length,
    completionist: completed,
  };

  return ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const progress = progressById[definition.id] ?? 0;
    const alreadyUnlocked = unlockedMap.has(definition.id);
    const shouldUnlock = progress >= definition.target;
    const newlyUnlocked = shouldUnlock && !alreadyUnlocked;

    return {
      definition,
      progress: Math.min(progress, definition.target),
      target: definition.target,
      unlocked: shouldUnlock,
      unlockedAt: alreadyUnlocked
        ? (unlockedMap.get(definition.id) ?? null)
        : newlyUnlocked
          ? new Date().toISOString()
          : null,
      newlyUnlocked,
    };
  });
}
