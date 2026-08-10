import type { Comic } from "@/types/comic";
import type { UserRating } from "@/types/library";

export type ReadingStatus =
  | "wishlist"
  | "reading"
  | "completed"
  | "abandoned";

export interface BacklogComic {
  comic: Comic;
  status: ReadingStatus;
  addedAt: string;
  updatedAt: string;
}

export type BacklogStatusFilter = ReadingStatus | "all";

export type BacklogSortField =
  | "title"
  | "addedAt"
  | "userRating"
  | "releaseYear";

export type BacklogSortDirection = "asc" | "desc";

export interface BacklogSortOptions {
  field: BacklogSortField;
  direction: BacklogSortDirection;
}

export interface BacklogStatusCounts {
  wishlist: number;
  reading: number;
  completed: number;
  abandoned: number;
  total: number;
}

export interface BacklogViewOptions {
  statusFilter: BacklogStatusFilter;
  sort: BacklogSortOptions;
  ratingsByComicId?: ReadonlyMap<string, UserRating | null>;
}

export const READING_STATUS_OPTIONS: readonly {
  id: ReadingStatus;
  label: string;
}[] = [
  { id: "wishlist", label: "Quero Ler" },
  { id: "reading", label: "Lendo" },
  { id: "completed", label: "Concluído" },
  { id: "abandoned", label: "Abandonado" },
] as const;

export function getReadingStatusLabel(status: ReadingStatus): string {
  const match = READING_STATUS_OPTIONS.find((item) => item.id === status);
  return match?.label ?? status;
}

export function isReadingStatus(value: string): value is ReadingStatus {
  return (
    value === "wishlist" ||
    value === "reading" ||
    value === "completed" ||
    value === "abandoned"
  );
}
