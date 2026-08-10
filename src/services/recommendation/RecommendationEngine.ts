import type { ComicTypeId } from "@/types/comic-type";
import { getComicTypeLabel } from "@/types/comic-type";
import type { ComicPublisherId } from "@/types/publisher";
import type { UserPreferences } from "@/types/preferences";
import type {
  BuildTasteProfileOptions,
  ColdStartMode,
  DimensionStats,
  RatedTasteSignal,
  RecommendationCandidate,
  ScoreBreakdown,
  ScoreCandidateOptions,
  ScoredCandidate,
  SelectCandidateOptions,
  TasteProfile,
  UserGlobalScore,
} from "@/types/recommendation-engine";

export const DISCOVERY_RATE = 0.2;
export const COLD_START_DISCOVERY_RATE = 0.55;
export const RATING_MIDPOINT = 3;
export const HIGH_RATING_THRESHOLD = 4;
export const LOW_RATING_THRESHOLD = 2;
export const SCORE_BASE = 50;
export const MAX_SCORE = 100;
export const MIN_SCORE = 1;
export const COLD_START_RATED_THRESHOLD = 3;
export const BOOTSTRAP_RATED_THRESHOLD = 8;
export const TEMPORAL_HALF_LIFE_DAYS = 60;

type RandomFn = () => number;

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function uniqueReasons(reasons: readonly string[]): string[] {
  return [...new Set(reasons.filter((item) => item.trim().length > 0))].slice(
    0,
    3,
  );
}

function jaccardSimilarity(
  left: readonly string[],
  right: readonly string[],
): number {
  const a = new Set(left.map(normalizeKey).filter(Boolean));
  const b = new Set(right.map(normalizeKey).filter(Boolean));

  if (a.size === 0 || b.size === 0) {
    return 0;
  }

  let intersection = 0;

  for (const value of a) {
    if (b.has(value)) {
      intersection += 1;
    }
  }

  const union = a.size + b.size - intersection;

  if (union <= 0) {
    return 0;
  }

  return intersection / union;
}

export function computeTemporalWeight(
  ratedAt: string | undefined,
  now: Date,
  halfLifeDays = TEMPORAL_HALF_LIFE_DAYS,
): number {
  if (!ratedAt) {
    return 0.75;
  }

  const timestamp = new Date(ratedAt).getTime();

  if (Number.isNaN(timestamp)) {
    return 0.75;
  }

  const ageDays = Math.max(0, (now.getTime() - timestamp) / 86_400_000);
  return Math.exp(-ageDays / halfLifeDays);
}

function resolveColdStartMode(ratedCount: number): ColdStartMode {
  if (ratedCount < COLD_START_RATED_THRESHOLD) {
    return "explore";
  }

  if (ratedCount < BOOTSTRAP_RATED_THRESHOLD) {
    return "bootstrapping";
  }

  return "personalized";
}

function globalScoreLabel(score: number, ratedCount: number): string {
  if (ratedCount === 0) {
    return "Explorador iniciante";
  }

  if (score >= 80) {
    return "Crítico experiente";
  }

  if (score >= 60) {
    return "Leitor engajado";
  }

  if (score >= 40) {
    return "Em formação";
  }

  return "Começando a jornada";
}

function buildDimensionStats(
  entries: readonly { key: string; rating: number; temporal: number }[],
): Map<string, DimensionStats> {
  const raw = new Map<
    string,
    { sum: number; count: number; temporalSum: number }
  >();

  for (const entry of entries) {
    const key = normalizeKey(entry.key);

    if (!key) {
      continue;
    }

    const current = raw.get(key) ?? { sum: 0, count: 0, temporalSum: 0 };
    current.sum += entry.rating * entry.temporal;
    current.count += 1;
    current.temporalSum += entry.temporal;
    raw.set(key, current);
  }

  const stats = new Map<string, DimensionStats>();

  for (const [key, value] of raw.entries()) {
    const divisor = value.temporalSum > 0 ? value.temporalSum : value.count;
    const average = value.sum / divisor;
    const temporalWeight = value.temporalSum / Math.max(1, value.count);
    const weight =
      (average - RATING_MIDPOINT) *
      (1 + Math.log2(1 + value.count)) *
      (0.7 + temporalWeight * 0.3);

    stats.set(key, {
      key,
      sum: value.sum,
      count: value.count,
      average,
      weight,
      temporalWeight,
    });
  }

  return stats;
}

function dimensionContribution(
  keys: readonly string[],
  stats: ReadonlyMap<string, DimensionStats>,
  multiplier: number,
): { score: number; reasons: string[] } {
  if (keys.length === 0 || stats.size === 0) {
    return { score: 0, reasons: [] };
  }

  let total = 0;
  let matched = 0;
  const reasons: string[] = [];

  for (const key of keys) {
    const normalized = normalizeKey(key);
    const dimension = stats.get(normalized);

    if (!dimension) {
      continue;
    }

    matched += 1;
    total += dimension.weight * multiplier;

    if (dimension.average >= HIGH_RATING_THRESHOLD) {
      reasons.push(`Você avalia bem títulos de ${key}`);
    } else if (dimension.average < LOW_RATING_THRESHOLD) {
      reasons.push(`Você costuma avaliar mal títulos de ${key}`);
    }
  }

  if (matched === 0) {
    return { score: 0, reasons: [] };
  }

  return { score: total / matched, reasons };
}

function similarityToAnchors(
  candidate: RecommendationCandidate,
  anchors: readonly RatedTasteSignal[],
  mode: "liked" | "disliked" | "favorite",
  now: Date,
): { score: number; reasons: string[]; temporalBoost: number } {
  if (anchors.length === 0) {
    return { score: 0, reasons: [], temporalBoost: 0 };
  }

  let best = 0;
  let bestTemporal = 0;

  for (const anchor of anchors) {
    const genreSimilarity = jaccardSimilarity(candidate.genres, anchor.genres);
    const publisherMatch =
      normalizeKey(candidate.publisher) === normalizeKey(anchor.publisher) ||
      candidate.publisherId === anchor.publisherId
        ? 0.25
        : 0;
    const typeMatch = candidate.type === anchor.type ? 0.15 : 0;
    const ratingFactor =
      mode === "disliked"
        ? (LOW_RATING_THRESHOLD - anchor.rating) / LOW_RATING_THRESHOLD
        : anchor.rating / 5;
    const temporal = computeTemporalWeight(anchor.ratedAt, now);
    const similarity =
      (genreSimilarity * 0.6 + publisherMatch + typeMatch * ratingFactor) *
      (0.65 + temporal * 0.35);

    if (similarity > best) {
      best = similarity;
      bestTemporal = temporal;
    }
  }

  if (best <= 0.05) {
    return { score: 0, reasons: [], temporalBoost: 0 };
  }

  if (mode === "favorite") {
    return {
      score: best * 28,
      temporalBoost: bestTemporal * 8,
      reasons:
        best >= 0.3 ? ["Parecido com HQs da sua lista de favoritos"] : [],
    };
  }

  if (mode === "liked") {
    return {
      score: best * 22,
      temporalBoost: bestTemporal * 6,
      reasons: best >= 0.35 ? ["Parecido com HQs que você avaliou bem"] : [],
    };
  }

  return {
    score: best * 28,
    temporalBoost: 0,
    reasons: best >= 0.35 ? ["Parecido com HQs que você avaliou mal"] : [],
  };
}

export function computeUserGlobalScore(
  ratings: readonly RatedTasteSignal[],
  now: Date = new Date(),
): UserGlobalScore {
  const valid = ratings.filter(
    (item) =>
      Number.isFinite(item.rating) && item.rating >= 0.5 && item.rating <= 5,
  );
  const favoriteCount = valid.filter((item) => item.favorite).length;

  if (valid.length === 0) {
    return {
      value: 12,
      averageRating: null,
      ratedCount: 0,
      favoriteCount: 0,
      consistency: 0,
      recencyBias: 0,
      label: globalScoreLabel(12, 0),
    };
  }

  let weightedSum = 0;
  let weightTotal = 0;
  let plainSum = 0;

  for (const item of valid) {
    const temporal = computeTemporalWeight(item.ratedAt, now);
    weightedSum += item.rating * temporal;
    weightTotal += temporal;
    plainSum += item.rating;
  }

  const averageRating = plainSum / valid.length;
  const weightedAverage = weightedSum / Math.max(weightTotal, 1e-6);
  const variance =
    valid.reduce(
      (acc, item) => acc + (item.rating - averageRating) ** 2,
      0,
    ) / valid.length;
  const consistency = clamp(1 - Math.sqrt(variance) / 2.5, 0, 1);
  const recencyBias = clamp(Math.abs(weightedAverage - averageRating) / 2, 0, 1);
  const volumeFactor = clamp(Math.log2(1 + valid.length) / Math.log2(26), 0, 1);
  const favoriteFactor = clamp(favoriteCount / Math.max(3, valid.length), 0, 1);
  const value = Math.round(
    clamp(
      averageRating * 12 +
        volumeFactor * 25 +
        consistency * 18 +
        favoriteFactor * 12 +
        (1 - recencyBias) * 8 +
        weightedAverage * 2,
      MIN_SCORE,
      MAX_SCORE,
    ),
  );

  return {
    value,
    averageRating: Math.round(averageRating * 10) / 10,
    ratedCount: valid.length,
    favoriteCount,
    consistency: Math.round(consistency * 100) / 100,
    recencyBias: Math.round(recencyBias * 100) / 100,
    label: globalScoreLabel(value, valid.length),
  };
}

export class RecommendationEngine {
  private readonly random: RandomFn;

  constructor(random: RandomFn = Math.random) {
    this.random = random;
  }

  buildTasteProfile(
    ratings: readonly RatedTasteSignal[],
    options: BuildTasteProfileOptions = {},
  ): TasteProfile {
    const now = options.now ?? new Date();
    const valid = ratings.filter(
      (item) =>
        Number.isFinite(item.rating) && item.rating >= 0.5 && item.rating <= 5,
    );

    const genreEntries = valid.flatMap((item) => {
      const genres = item.genres.length > 0 ? item.genres : ["Sem gênero"];
      const temporal = computeTemporalWeight(item.ratedAt, now);
      return genres.map((genre) => ({
        key: genre,
        rating: item.rating,
        temporal,
      }));
    });

    const publisherEntries = valid.map((item) => ({
      key: item.publisher.trim() || item.publisherId,
      rating: item.rating,
      temporal: computeTemporalWeight(item.ratedAt, now),
    }));

    const typeEntries = valid.map((item) => ({
      key: item.type,
      rating: item.rating,
      temporal: computeTemporalWeight(item.ratedAt, now),
    }));

    const favoritesFromRatings = valid.filter((item) => item.favorite);
    const favorites =
      options.favorites && options.favorites.length > 0
        ? options.favorites
        : favoritesFromRatings;

    const coldStartMode = resolveColdStartMode(valid.length);
    const globalScore = computeUserGlobalScore(valid, now);

    return {
      genres: buildDimensionStats(genreEntries),
      publishers: buildDimensionStats(publisherEntries),
      types: buildDimensionStats(typeEntries),
      liked: valid.filter((item) => item.rating >= HIGH_RATING_THRESHOLD),
      disliked: valid.filter((item) => item.rating < LOW_RATING_THRESHOLD),
      favorites,
      ratedCount: valid.length,
      globalScore,
      isColdStart: coldStartMode !== "personalized",
      coldStartMode,
    };
  }

  scoreCandidate(
    candidate: RecommendationCandidate,
    profile: TasteProfile,
    options: ScoreCandidateOptions = {},
  ): ScoreBreakdown {
    const includeExploration = options.includeExploration ?? false;
    const now = options.now ?? new Date();

    if (profile.coldStartMode === "explore") {
      const exploration = includeExploration ? this.random() * 30 : 12;
      const coldStartBoost = 10;
      return {
        base: SCORE_BASE,
        genreScore: 0,
        publisherScore: 0,
        typeScore: 0,
        similarityBonus: 0,
        favoriteBonus: 0,
        dislikePenalty: 0,
        temporalBoost: 0,
        coldStartBoost,
        globalAffinity: profile.globalScore.value * 0.05,
        exploration,
        total: clamp(
          SCORE_BASE + coldStartBoost + exploration * COLD_START_DISCOVERY_RATE,
          MIN_SCORE,
          MAX_SCORE,
        ),
        reasons: [
          "Modo descoberta para novos leitores",
          "Avalie algumas HQs para personalizar melhor",
        ],
      };
    }

    const genre = dimensionContribution(
      candidate.genres.length > 0 ? candidate.genres : ["Sem gênero"],
      profile.genres,
      8,
    );
    const publisher = dimensionContribution(
      [candidate.publisher.trim() || candidate.publisherId],
      profile.publishers,
      7,
    );
    const type = dimensionContribution([candidate.type], profile.types, 6);
    const liked = similarityToAnchors(candidate, profile.liked, "liked", now);
    const favorites = similarityToAnchors(
      candidate,
      profile.favorites,
      "favorite",
      now,
    );
    const disliked = similarityToAnchors(
      candidate,
      profile.disliked,
      "disliked",
      now,
    );
    const exploration = includeExploration
      ? this.random() *
        (profile.coldStartMode === "bootstrapping" ? 26 : 20)
      : 0;
    const temporalBoost = liked.temporalBoost + favorites.temporalBoost;
    const coldStartBoost =
      profile.coldStartMode === "bootstrapping" ? 6 : 0;
    const globalAffinity =
      ((profile.globalScore.value - 50) / 50) *
      (genre.score + publisher.score + type.score > 0 ? 4 : 1);

    const tasteTotal =
      SCORE_BASE +
      genre.score +
      publisher.score +
      type.score +
      liked.score +
      favorites.score +
      temporalBoost +
      coldStartBoost +
      globalAffinity -
      disliked.score;

    const discovery =
      profile.coldStartMode === "bootstrapping"
        ? 0.35
        : DISCOVERY_RATE;

    const total = clamp(
      tasteTotal * (1 - discovery) + exploration,
      MIN_SCORE,
      MAX_SCORE,
    );

    const reasons = uniqueReasons([
      ...genre.reasons,
      ...publisher.reasons,
      ...(type.score > 0
        ? [`Tipo ${getComicTypeLabel(candidate.type)} combina com seu gosto`]
        : []),
      ...favorites.reasons,
      ...liked.reasons,
      ...disliked.reasons,
      ...(temporalBoost > 4 ? ["Influenciado pelas suas notas mais recentes"] : []),
      ...(profile.coldStartMode === "bootstrapping"
        ? ["Ainda calibrando seu perfil"]
        : []),
    ]);

    if (reasons.length === 0) {
      reasons.push("Combina com o seu histórico de avaliações");
    }

    return {
      base: SCORE_BASE,
      genreScore: genre.score,
      publisherScore: publisher.score,
      typeScore: type.score,
      similarityBonus: liked.score,
      favoriteBonus: favorites.score,
      dislikePenalty: disliked.score,
      temporalBoost,
      coldStartBoost,
      globalAffinity,
      exploration,
      total,
      reasons,
    };
  }

  rankCandidates<T extends RecommendationCandidate>(
    candidates: readonly T[],
    profile: TasteProfile,
    options: ScoreCandidateOptions = {},
  ): ScoredCandidate<T>[] {
    return candidates
      .map((candidate) => {
        const breakdown = this.scoreCandidate(candidate, profile, options);
        return {
          candidate,
          score: breakdown.total,
          breakdown,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.candidate.title.localeCompare(b.candidate.title, "pt-BR"),
      );
  }

  rankSimilarToFavorites<T extends RecommendationCandidate>(
    candidates: readonly T[],
    profile: TasteProfile,
    options: ScoreCandidateOptions = {},
  ): ScoredCandidate<T>[] {
    if (profile.favorites.length === 0) {
      return this.rankCandidates(candidates, profile, options);
    }

    return this.rankCandidates(candidates, profile, options)
      .slice()
      .sort(
        (a, b) =>
          b.breakdown.favoriteBonus - a.breakdown.favoriteBonus ||
          b.score - a.score ||
          a.candidate.title.localeCompare(b.candidate.title, "pt-BR"),
      );
  }

  selectCandidate<T extends RecommendationCandidate>(
    candidates: readonly T[],
    profile: TasteProfile,
    options: SelectCandidateOptions = {},
  ): T | null {
    if (candidates.length === 0) {
      return null;
    }

    const discoveryRate =
      options.discoveryRate ??
      (profile.coldStartMode === "explore"
        ? COLD_START_DISCOVERY_RATE
        : profile.coldStartMode === "bootstrapping"
          ? 0.35
          : DISCOVERY_RATE);

    if (this.random() < discoveryRate) {
      const index = Math.floor(this.random() * candidates.length);
      return candidates[index] ?? candidates[0] ?? null;
    }

    const ranked = this.rankCandidates(candidates, profile, {
      includeExploration: false,
    });

    return ranked[0]?.candidate ?? null;
  }

  derivePreferences(profile: TasteProfile): UserPreferences {
    const favoriteGenres = Array.from(profile.genres.values())
      .filter((item) => item.average >= HIGH_RATING_THRESHOLD && item.count >= 1)
      .sort(
        (a, b) =>
          b.average - a.average ||
          b.count - a.count ||
          a.key.localeCompare(b.key),
      )
      .slice(0, 5)
      .map((item) => item.key);

    const dislikedGenres = Array.from(profile.genres.values())
      .filter((item) => item.average < LOW_RATING_THRESHOLD && item.count >= 1)
      .sort(
        (a, b) =>
          a.average - b.average ||
          b.count - a.count ||
          a.key.localeCompare(b.key),
      )
      .slice(0, 5)
      .map((item) => item.key);

    const favoritePublishers = Array.from(profile.publishers.values())
      .filter((item) => item.average >= HIGH_RATING_THRESHOLD && item.count >= 1)
      .sort(
        (a, b) =>
          b.average - a.average ||
          b.count - a.count ||
          a.key.localeCompare(b.key),
      )
      .slice(0, 5)
      .map((item) => item.key);

    const preferredComicTypes = Array.from(profile.types.values())
      .filter((item) => item.average >= HIGH_RATING_THRESHOLD && item.count >= 1)
      .sort(
        (a, b) =>
          b.average - a.average ||
          b.count - a.count ||
          a.key.localeCompare(b.key),
      )
      .map((item) => item.key as ComicTypeId);

    return {
      favoriteGenres,
      dislikedGenres,
      favoritePublishers,
      preferredComicTypes,
    };
  }
}

export function libraryItemToTasteSignal(item: {
  comic: {
    id: string;
    publisher: string;
    publisherId: ComicPublisherId;
    genres: string[];
    type: ComicTypeId;
  };
  userRating: number | null;
  favorite?: boolean;
  updatedAt?: string;
  addedAt?: string;
}): RatedTasteSignal | null {
  if (item.userRating === null) {
    return null;
  }

  return {
    comicId: item.comic.id,
    rating: item.userRating,
    publisher: item.comic.publisher,
    publisherId: item.comic.publisherId,
    genres: item.comic.genres,
    type: item.comic.type,
    ...(item.updatedAt || item.addedAt
      ? { ratedAt: item.updatedAt ?? item.addedAt }
      : {}),
    ...(item.favorite !== undefined ? { favorite: item.favorite } : {}),
  };
}

export function comicRatingToTasteSignal(rating: {
  comicId: string;
  rating: number;
  publisher: string;
  publisherId: ComicPublisherId;
  genres: string[];
  type: ComicTypeId;
  updatedAt?: string;
  createdAt?: string;
  favorite?: boolean;
}): RatedTasteSignal {
  return {
    comicId: rating.comicId,
    rating: rating.rating,
    publisher: rating.publisher,
    publisherId: rating.publisherId,
    genres: rating.genres,
    type: rating.type,
    ...(rating.updatedAt || rating.createdAt
      ? { ratedAt: rating.updatedAt ?? rating.createdAt }
      : {}),
    ...(rating.favorite !== undefined ? { favorite: rating.favorite } : {}),
  };
}

export function favoritesFromLibrary(
  items: ReadonlyArray<{
    comic: {
      id: string;
      publisher: string;
      publisherId: ComicPublisherId;
      genres: string[];
      type: ComicTypeId;
    };
    favorite: boolean;
    userRating: number | null;
    updatedAt?: string;
    addedAt?: string;
  }>,
): RatedTasteSignal[] {
  return items
    .filter((item) => item.favorite)
    .map((item) => ({
      comicId: item.comic.id,
      rating: item.userRating ?? 5,
      publisher: item.comic.publisher,
      publisherId: item.comic.publisherId,
      genres: item.comic.genres,
      type: item.comic.type,
      favorite: true,
      ...(item.updatedAt || item.addedAt
        ? { ratedAt: item.updatedAt ?? item.addedAt }
        : {}),
    }));
}
