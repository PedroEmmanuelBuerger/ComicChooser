import type { BacklogComic } from "@/types/backlog";
import type { CountShare, PublisherShare } from "@/types/stats";

function percentage(count: number, total: number): number {
  if (total <= 0) {
    return 0;
  }

  return Math.round((count / total) * 1000) / 10;
}

export interface BacklogStats {
  totalBacklog: number;
  completed: number;
  abandoned: number;
  reading: number;
  wishlist: number;
  completionRate: number | null;
  averageDaysToComplete: number | null;
  topPublishers: PublisherShare[];
  topGenres: CountShare[];
}

export function computeBacklogStats(
  items: readonly BacklogComic[],
): BacklogStats {
  const completedItems = items.filter((item) => item.status === "completed");
  const abandonedItems = items.filter((item) => item.status === "abandoned");
  const readingItems = items.filter((item) => item.status === "reading");
  const wishlistItems = items.filter((item) => item.status === "wishlist");
  const finished = completedItems.length + abandonedItems.length;
  const completionRate =
    finished > 0
      ? Math.round((completedItems.length / finished) * 1000) / 10
      : null;

  const durations = completedItems
    .map((item) => {
      const added = new Date(item.addedAt).getTime();
      const updated = new Date(item.updatedAt).getTime();

      if (Number.isNaN(added) || Number.isNaN(updated) || updated < added) {
        return null;
      }

      return (updated - added) / 86_400_000;
    })
    .filter((value): value is number => value !== null);

  const averageDaysToComplete =
    durations.length > 0
      ? Math.round(
          (durations.reduce((acc, value) => acc + value, 0) / durations.length) *
            10,
        ) / 10
      : null;

  const publisherCounts = new Map<
    string,
    { publisherId: PublisherShare["publisherId"]; count: number }
  >();
  const genreCounts = new Map<string, number>();

  for (const item of items) {
    const publisherLabel = item.comic.publisher.trim() || "Desconhecida";
    const publisherCurrent = publisherCounts.get(publisherLabel);
    publisherCounts.set(publisherLabel, {
      publisherId: item.comic.publisherId,
      count: (publisherCurrent?.count ?? 0) + 1,
    });

    const genres =
      item.comic.genres.length > 0 ? item.comic.genres : ["Sem gênero"];

    for (const genre of genres) {
      const label = genre.trim() || "Sem gênero";
      genreCounts.set(label, (genreCounts.get(label) ?? 0) + 1);
    }
  }

  const topPublishers: PublisherShare[] = Array.from(publisherCounts.entries())
    .map(([label, value]) => ({
      label,
      publisherId: value.publisherId,
      count: value.count,
      percentage: percentage(value.count, items.length),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"))
    .slice(0, 5);

  const topGenres: CountShare[] = Array.from(genreCounts.entries())
    .map(([label, count]) => ({
      label,
      count,
      percentage: percentage(count, items.length),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"))
    .slice(0, 5);

  return {
    totalBacklog: items.length,
    completed: completedItems.length,
    abandoned: abandonedItems.length,
    reading: readingItems.length,
    wishlist: wishlistItems.length,
    completionRate,
    averageDaysToComplete,
    topPublishers,
    topGenres,
  };
}
