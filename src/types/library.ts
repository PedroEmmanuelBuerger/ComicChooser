import type { Comic } from "@/types/comic";
import type { ComicTypeId } from "@/types/comic-type";

export type LibraryStatus =
  | "wishlist"
  | "reading"
  | "completed"
  | "rejected";

export type LibraryTab = "completed" | "favorites" | "rejected";

export type UserRating = number;

export interface LibraryItem {
  comic: Comic;
  status: LibraryStatus;
  userRating: UserRating | null;
  favorite: boolean;
  addedAt: string;
  updatedAt: string;
}

export interface LibraryComic {
  comic: Comic;
  status: LibraryStatus;
}

export function buildComicKey(type: ComicTypeId, id: string): string {
  return `${type}:${id}`;
}

export function getLibraryComicKey(item: LibraryItem): string {
  return buildComicKey(item.comic.type, item.comic.id);
}

export function filterLibraryByTab(
  items: readonly LibraryItem[],
  tab: LibraryTab,
): LibraryItem[] {
  if (tab === "favorites") {
    return items.filter((item) => item.favorite);
  }

  if (tab === "rejected") {
    return items.filter((item) => item.status === "rejected");
  }

  return items.filter((item) => item.status === "completed");
}

export function findLibraryItem(
  items: readonly LibraryItem[],
  comicId: string,
): LibraryItem | undefined {
  return items.find((item) => item.comic.id === comicId);
}

export function isValidUserRating(value: number): value is UserRating {
  if (!Number.isFinite(value) || value < 0.5 || value > 5) {
    return false;
  }

  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;
}

export function formatUserRating(value: number | null): string {
  if (value === null) {
    return "—";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function getLibraryTabLabel(tab: LibraryTab): string {
  if (tab === "favorites") {
    return "Favoritos";
  }

  if (tab === "rejected") {
    return "Rejeitados";
  }

  return "Lidos";
}
