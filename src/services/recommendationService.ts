export {
  RecommendationServiceError,
  getRandomRecommendation,
  type GetRecommendationInput,
  type RecommendationSearchMode,
} from "@/services/recommendation/recommendationService";

export {
  RecommendationEngine,
  DISCOVERY_RATE,
  COLD_START_DISCOVERY_RATE,
  computeTemporalWeight,
  computeUserGlobalScore,
  comicRatingToTasteSignal,
  favoritesFromLibrary,
  libraryItemToTasteSignal,
} from "@/services/recommendation/RecommendationEngine";

export { PersonalRecommendationService } from "@/services/recommendation/personalRecommendationService";

export {
  RecommendationCacheService,
  clearRecommendationCache,
} from "@/services/recommendation/recommendationCacheService";
