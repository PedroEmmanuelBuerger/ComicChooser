import type { ComicTypeId } from "@/types/comic-type";
import type { ComicPublisherId } from "@/types/publisher";

export interface Comic {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  releaseYear?: number;
  pageCount?: number;
  communityRating?: number;
}

export interface ComicRating {
  comicId: string;
  rating: number;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  createdAt: string;
  updatedAt: string;
}

export function isValidComicRating(value: number): boolean {
  if (!Number.isFinite(value) || value < 0.5 || value > 5) {
    return false;
  }

  return Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;
}

export function formatComicRating(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
