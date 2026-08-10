import type { ComicTypeId } from "@/types/comic-type";
import type { GenreId } from "@/types/genre";
import type { ComicPublisherId } from "@/types/publisher";

export interface RecommendationResult {
  id: string;
  gcdIssueId: number;
  gcdSeriesId?: number;
  title: string;
  description: string;
  coverUrl: string;
  type: ComicTypeId;
  genre: string;
  genres: string[];
  genreId: GenreId | "random";
  isSurpriseMode: boolean;
  publisherId: ComicPublisherId;
  publisher: string;
  releaseYear?: number;
  pageCount?: number;
  communityRating?: number;
}
