import type { ComicTypeId } from "@/types/comic-type";

export type InteractionAction = "LIBRARY" | "RATED" | "DISLIKED" | "FAVORITED";

export interface ComicInteraction {
  comicId: string;
  type?: ComicTypeId;
  action: InteractionAction;
  date: string;
  rating?: number;
}

export interface UserPreferences {
  favoriteGenres: string[];
  dislikedGenres: string[];
  favoritePublishers: string[];
  preferredComicTypes?: ComicTypeId[];
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  favoriteGenres: [],
  dislikedGenres: [],
  favoritePublishers: [],
  preferredComicTypes: [],
};

export interface ScoredRecommendation {
  id: string;
  type: ComicTypeId;
  title: string;
  year: string;
  coverUrl: string;
  genres: string[];
  overview: string;
  communityRating: number;
  compatibility: number;
  reason: string;
}
