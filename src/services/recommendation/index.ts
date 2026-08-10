export {
  RecommendationEngine,
  DISCOVERY_RATE,
  COLD_START_DISCOVERY_RATE,
  COLD_START_RATED_THRESHOLD,
  BOOTSTRAP_RATED_THRESHOLD,
  HIGH_RATING_THRESHOLD,
  LOW_RATING_THRESHOLD,
  RATING_MIDPOINT,
  SCORE_BASE,
  TEMPORAL_HALF_LIFE_DAYS,
  computeTemporalWeight,
  computeUserGlobalScore,
  comicRatingToTasteSignal,
  favoritesFromLibrary,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";

export {
  RecommendationServiceError,
  getRandomRecommendation,
  type GetRecommendationInput,
  type RecommendationSearchMode,
} from "@/services/recommendation/recommendationService";

export { PersonalRecommendationService } from "@/services/recommendation/personalRecommendationService";

export {
  RecommendationCacheService,
  buildProfileFingerprint,
  clearRecommendationCache,
  getCachedRecommendations,
  setCachedRecommendations,
} from "@/services/recommendation/recommendationCacheService";
