import type { ComicTypeId } from "@/types/comic-type";
import type { ComicPublisherId } from "@/types/publisher";

export type HistoryPublisherFilter = ComicPublisherId | "all";
export type HistoryGenreFilter = string;

export interface HistoryItem {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  publisher: string;
  publisherId: ComicPublisherId;
  type: ComicTypeId;
  genre: string;
  rating?: number;
  recommendedAt: string;
}

export function filterHistoryItems(
  items: readonly HistoryItem[],
  publisherFilter: HistoryPublisherFilter,
  genreFilter: HistoryGenreFilter,
): HistoryItem[] {
  return items.filter((item) => {
    const publisherMatch =
      publisherFilter === "all" || item.publisherId === publisherFilter;
    const genreMatch =
      genreFilter === "all" ||
      item.genre.toLowerCase() === genreFilter.toLowerCase();

    return publisherMatch && genreMatch;
  });
}

export function collectHistoryPublishers(
  items: readonly HistoryItem[],
): ComicPublisherId[] {
  const ids = new Set<ComicPublisherId>();

  for (const item of items) {
    ids.add(item.publisherId);
  }

  return [...ids].sort((a, b) => a.localeCompare(b));
}

export function collectHistoryGenres(items: readonly HistoryItem[]): string[] {
  const genres = new Set<string>();

  for (const item of items) {
    const genre = item.genre.trim();

    if (genre.length > 0) {
      genres.add(genre);
    }
  }

  return [...genres].sort((a, b) => a.localeCompare(b, "pt-BR"));
}
