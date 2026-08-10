import type { ComicTypeId } from "@/types/comic-type";
import type { ComicPublisherId } from "@/types/publisher";

export type ColdStartMode = "explore" | "bootstrapping" | "personalized";

export interface RatedTasteSignal {
  comicId: string;
  rating: number;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  ratedAt?: string;
  favorite?: boolean;
}

export interface RecommendationCandidate {
  id: string;
  title: string;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
}

export interface DimensionStats {
  key: string;
  sum: number;
  count: number;
  average: number;
  weight: number;
  temporalWeight: number;
}

export interface UserGlobalScore {
  value: number;
  averageRating: number | null;
  ratedCount: number;
  favoriteCount: number;
  consistency: number;
  recencyBias: number;
  label: string;
}

export interface TasteProfile {
  genres: ReadonlyMap<string, DimensionStats>;
  publishers: ReadonlyMap<string, DimensionStats>;
  types: ReadonlyMap<string, DimensionStats>;
  liked: readonly RatedTasteSignal[];
  disliked: readonly RatedTasteSignal[];
  favorites: readonly RatedTasteSignal[];
  ratedCount: number;
  globalScore: UserGlobalScore;
  isColdStart: boolean;
  coldStartMode: ColdStartMode;
}

export interface ScoreBreakdown {
  base: number;
  genreScore: number;
  publisherScore: number;
  typeScore: number;
  similarityBonus: number;
  favoriteBonus: number;
  dislikePenalty: number;
  temporalBoost: number;
  coldStartBoost: number;
  globalAffinity: number;
  exploration: number;
  total: number;
  reasons: string[];
}

export interface ScoredCandidate<T extends RecommendationCandidate> {
  candidate: T;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface ScoreCandidateOptions {
  includeExploration?: boolean;
  now?: Date;
}

export interface SelectCandidateOptions {
  discoveryRate?: number;
}

export interface BuildTasteProfileOptions {
  now?: Date;
  favorites?: readonly RatedTasteSignal[];
}
