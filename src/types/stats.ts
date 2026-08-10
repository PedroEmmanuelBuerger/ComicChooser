import type { LibraryItem } from "@/types/library";
import type { PublisherId } from "@/types/publisher";
import type {
  ColdStartMode,
  UserGlobalScore,
} from "@/types/recommendation-engine";

export interface CountShare {
  label: string;
  count: number;
  percentage: number;
}

export interface PublisherShare extends CountShare {
  publisherId: PublisherId;
}

export interface MonthlyActivityPoint {
  key: string;
  label: string;
  count: number;
}

export interface RatingDistributionPoint {
  rating: string;
  count: number;
}

export interface RatingStats {
  ratedCount: number;
  averageRating: number | null;
  highestRating: number | null;
  lowestRating: number | null;
}

export interface BacklogDashboardStats {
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

export interface LibraryStats {
  totalRecommendations: number;
  totalLibrary: number;
  completedComics: number;
  readingComics: number;
  wishlistComics: number;
  rejectedComics: number;
  favoriteComics: number;
  ratings: RatingStats;
  globalScore: UserGlobalScore;
  coldStartMode: ColdStartMode;
  isColdStart: boolean;
  favoritePublisher: PublisherShare | null;
  favoriteGenre: CountShare | null;
  topGenres: CountShare[];
  publishers: PublisherShare[];
  monthlyActivity: MonthlyActivityPoint[];
  ratingDistribution: RatingDistributionPoint[];
  topRated: LibraryItem[];
  topFavorites: LibraryItem[];
  backlog: BacklogDashboardStats;
  insights: string[];
  computedAt: string;
}

export type AchievementId =
  | "first-comic"
  | "collector"
  | "critic"
  | "explorer"
  | "completionist";

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  icon: string;
  target: number;
}

export interface UnlockedAchievement {
  id: AchievementId;
  unlockedAt: string;
}

export interface AchievementProgress {
  definition: AchievementDefinition;
  progress: number;
  target: number;
  unlocked: boolean;
  unlockedAt: string | null;
  newlyUnlocked: boolean;
}

export interface PersistedStatsSnapshot {
  computedAt: string;
  totalRecommendations: number;
  totalLibrary: number;
  completedComics: number;
  averageRating: number | null;
  ratedCount: number;
  favoritePublisher: string | null;
  favoriteGenre: string | null;
  globalScore: number | null;
  favoriteComics: number;
  coldStartMode: ColdStartMode;
}
