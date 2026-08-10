import {
  BOOTSTRAP_RATED_THRESHOLD,
  COLD_START_RATED_THRESHOLD,
  DISCOVERY_RATE,
  RecommendationEngine,
  computeTemporalWeight,
  computeUserGlobalScore,
} from "../src/services/recommendation/RecommendationEngine";
import {
  buildProfileFingerprint,
  clearRecommendationCache,
  getCachedRecommendations,
  setCachedRecommendations,
} from "../src/services/recommendation/recommendationCacheService";
import { mergeTasteSignals } from "../src/services/ratingService";
import { computeLibraryStats } from "../src/services/statsService";
import type { ComicRating } from "../src/types/comic";
import type { LibraryItem } from "../src/types/library";
import type { ScoredRecommendation } from "../src/types/preferences";
import type {
  RatedTasteSignal,
  RecommendationCandidate,
} from "../src/types/recommendation-engine";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function createSignal(
  partial: Partial<RatedTasteSignal> &
    Pick<RatedTasteSignal, "comicId" | "rating">,
): RatedTasteSignal {
  return {
    comicId: partial.comicId,
    rating: partial.rating,
    publisher: partial.publisher ?? "Marvel",
    publisherId: partial.publisherId ?? "marvel",
    genres: partial.genres ?? ["Ação"],
    type: partial.type ?? "hq",
    ...(partial.ratedAt ? { ratedAt: partial.ratedAt } : {}),
    ...(partial.favorite !== undefined ? { favorite: partial.favorite } : {}),
  };
}

function createCandidate(
  partial: Partial<RecommendationCandidate> &
    Pick<RecommendationCandidate, "id" | "title">,
): RecommendationCandidate {
  return {
    id: partial.id,
    title: partial.title,
    publisher: partial.publisher ?? "Marvel",
    publisherId: partial.publisherId ?? "marvel",
    genres: partial.genres ?? ["Ação"],
    type: partial.type ?? "hq",
  };
}

function createSequenceRandom(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

function runCoreWeights(): void {
  const now = new Date("2026-08-10T12:00:00.000Z");
  const ratings: RatedTasteSignal[] = [
    createSignal({
      comicId: "1",
      rating: 5,
      genres: ["Ação", "Super-heróis"],
      publisher: "Marvel",
      publisherId: "marvel",
      type: "hq",
      ratedAt: daysAgo(2),
      favorite: true,
    }),
    createSignal({
      comicId: "2",
      rating: 4.5,
      genres: ["Ação"],
      publisher: "Marvel",
      publisherId: "marvel",
      type: "hq",
      ratedAt: daysAgo(10),
    }),
    createSignal({
      comicId: "3",
      rating: 1,
      genres: ["Terror"],
      publisher: "Image",
      publisherId: "image",
      type: "graphic-novel",
      ratedAt: daysAgo(5),
    }),
    createSignal({
      comicId: "4",
      rating: 1.5,
      genres: ["Terror", "Suspense"],
      publisher: "Image",
      publisherId: "image",
      type: "graphic-novel",
      ratedAt: daysAgo(40),
    }),
    createSignal({
      comicId: "5",
      rating: 4,
      genres: ["Fantasia"],
      publisher: "DC",
      publisherId: "dc",
      type: "manga",
      ratedAt: daysAgo(100),
      favorite: true,
    }),
  ];

  const engine = new RecommendationEngine(() => 0.99);
  const profile = engine.buildTasteProfile(ratings, {
    now,
    favorites: ratings.filter((item) => item.favorite),
  });

  assert(profile.ratedCount === 5, "perfil deve contar 5 avaliações");
  assert(profile.favorites.length === 2, "deve carregar favoritos");
  assert(profile.coldStartMode === "bootstrapping", "5 notas = bootstrapping");
  assert(profile.globalScore.value > 0, "score global deve existir");
  assert(
    (profile.genres.get("ação")?.temporalWeight ?? 0) >
      (profile.genres.get("fantasia")?.temporalWeight ?? 0),
    "gênero com notas mais recentes deve ter maior peso temporal",
  );

  const likedCandidate = createCandidate({
    id: "like-me",
    title: "Similar aos bons",
    genres: ["Ação", "Super-heróis"],
    publisher: "Marvel",
    publisherId: "marvel",
    type: "hq",
  });
  const favoriteCandidate = createCandidate({
    id: "fav-me",
    title: "Similar ao favorito",
    genres: ["Ação", "Super-heróis"],
    publisher: "Marvel",
    publisherId: "marvel",
    type: "hq",
  });
  const dislikedCandidate = createCandidate({
    id: "avoid-me",
    title: "Similar aos ruins",
    genres: ["Terror", "Suspense"],
    publisher: "Image",
    publisherId: "image",
    type: "graphic-novel",
  });

  const likedScore = engine.scoreCandidate(likedCandidate, profile, {
    includeExploration: false,
    now,
  });
  const dislikedScore = engine.scoreCandidate(dislikedCandidate, profile, {
    includeExploration: false,
    now,
  });

  assert(
    likedScore.total > dislikedScore.total,
    "candidato similar às boas notas deve pontuar mais",
  );
  assert(likedScore.favoriteBonus > 0, "deve haver bônus de favoritos");
  assert(likedScore.temporalBoost > 0, "deve haver boost temporal");
  assert(dislikedScore.dislikePenalty > 0, "deve haver penalidade");

  const rankedFavorites = engine.rankSimilarToFavorites(
    [dislikedCandidate, favoriteCandidate, likedCandidate],
    profile,
    { includeExploration: false, now },
  );
  assert(
    rankedFavorites[0]?.candidate.id === "fav-me" ||
      rankedFavorites[0]?.candidate.id === "like-me",
    "rankSimilarToFavorites deve priorizar bônus de favoritos",
  );

  const exploitEngine = new RecommendationEngine(() => 0.5);
  const selectedBest = exploitEngine.selectCandidate(
    [dislikedCandidate, likedCandidate],
    profile,
    { discoveryRate: 0 },
  );
  assert(selectedBest?.id === "like-me", "seleção sem discovery escolhe o melhor");

  const discoveryPick = new RecommendationEngine(
    createSequenceRandom([0.05, 0]),
  ).selectCandidate([likedCandidate, dislikedCandidate], profile, {
    discoveryRate: DISCOVERY_RATE,
  });
  assert(discoveryPick?.id === "like-me", "discovery com índice 0");
}

function runColdStartAndGlobalScore(): void {
  const now = new Date("2026-08-10T12:00:00.000Z");
  const engine = new RecommendationEngine(() => 0.2);
  const empty = engine.buildTasteProfile([], { now });
  assert(empty.coldStartMode === "explore", "sem notas = cold start explore");
  assert(empty.isColdStart, "cold start ativo sem notas");
  assert(empty.globalScore.label.includes("iniciante"), "label de iniciante");

  const few = engine.buildTasteProfile(
    [
      createSignal({ comicId: "a", rating: 5, ratedAt: daysAgo(1) }),
      createSignal({ comicId: "b", rating: 4, ratedAt: daysAgo(2) }),
    ],
    { now },
  );
  assert(
    few.ratedCount < COLD_START_RATED_THRESHOLD,
    "threshold de cold start",
  );
  assert(few.coldStartMode === "explore", "2 notas = explore");

  const bootstrapSignals = Array.from(
    { length: COLD_START_RATED_THRESHOLD },
    (_, index) =>
      createSignal({
        comicId: `b${String(index)}`,
        rating: 4,
        ratedAt: daysAgo(index + 1),
      }),
  );
  const bootstrap = engine.buildTasteProfile(bootstrapSignals, { now });
  assert(
    bootstrap.coldStartMode === "bootstrapping",
    "3 notas = bootstrapping",
  );

  const personalizedSignals = Array.from(
    { length: BOOTSTRAP_RATED_THRESHOLD },
    (_, index) =>
      createSignal({
        comicId: `p${String(index)}`,
        rating: 4.5,
        ratedAt: daysAgo(index + 1),
        favorite: index < 2,
      }),
  );
  const personalized = engine.buildTasteProfile(personalizedSignals, { now });
  assert(
    personalized.coldStartMode === "personalized",
    "8 notas = personalized",
  );

  const recentHeavy = computeUserGlobalScore(
    [
      createSignal({ comicId: "1", rating: 5, ratedAt: daysAgo(1) }),
      createSignal({ comicId: "2", rating: 5, ratedAt: daysAgo(2) }),
      createSignal({ comicId: "3", rating: 2, ratedAt: daysAgo(200) }),
    ],
    now,
  );
  const oldHeavy = computeUserGlobalScore(
    [
      createSignal({ comicId: "1", rating: 2, ratedAt: daysAgo(1) }),
      createSignal({ comicId: "2", rating: 2, ratedAt: daysAgo(2) }),
      createSignal({ comicId: "3", rating: 5, ratedAt: daysAgo(200) }),
    ],
    now,
  );
  assert(
    recentHeavy.value >= oldHeavy.value,
    "notas recentes altas devem elevar o score global",
  );

  const recentWeight = computeTemporalWeight(daysAgo(1), now);
  const oldWeight = computeTemporalWeight(daysAgo(180), now);
  assert(recentWeight > oldWeight, "peso temporal recente > antigo");

  const coldScore = engine.scoreCandidate(
    createCandidate({ id: "x", title: "X" }),
    empty,
    { includeExploration: false, now },
  );
  assert(coldScore.coldStartBoost > 0, "cold start deve aplicar boost");
  assert(
    coldScore.reasons.some((reason) => reason.toLowerCase().includes("descoberta")),
    "cold start deve explicar descoberta",
  );
}

function runCache(): void {
  clearRecommendationCache();
  const fingerprint = buildProfileFingerprint([
    createSignal({ comicId: "1", rating: 5, favorite: true }),
  ]);
  const items: ScoredRecommendation[] = [
    {
      id: "10",
      type: "hq",
      title: "Cached",
      year: "2020",
      coverUrl: "",
      genres: ["Ação"],
      overview: "ok",
      communityRating: 0,
      compatibility: 88,
      reason: "cache",
    },
  ];

  setCachedRecommendations({
    key: "personal:all:12",
    items,
    profileFingerprint: fingerprint,
    ttlMs: 60_000,
  });

  const hit = getCachedRecommendations("personal:all:12", fingerprint);
  assert(hit !== null && hit[0]?.id === "10", "cache hit esperado");

  const missFingerprint = getCachedRecommendations(
    "personal:all:12",
    "outro-fingerprint",
  );
  assert(missFingerprint === null, "fingerprint diferente deve invalidar");

  setCachedRecommendations({
    key: "expired",
    items,
    profileFingerprint: fingerprint,
    ttlMs: 1,
    now: new Date(Date.now() - 10_000),
  });
  const expired = getCachedRecommendations(
    "expired",
    fingerprint,
    new Date(),
  );
  assert(expired === null, "entrada expirada deve ser ignorada");
  clearRecommendationCache();
}

function runStatsDashboard(): void {
  const library: LibraryItem[] = [
    {
      comic: {
        id: "10",
        title: "Favorito A",
        description: "",
        coverUrl: "",
        publisher: "Marvel",
        publisherId: "marvel",
        genres: ["Ação"],
        type: "hq",
      },
      status: "completed",
      userRating: 5,
      favorite: true,
      addedAt: daysAgo(3),
      updatedAt: daysAgo(1),
    },
    {
      comic: {
        id: "11",
        title: "Lido B",
        description: "",
        coverUrl: "",
        publisher: "DC",
        publisherId: "dc",
        genres: ["Fantasia"],
        type: "hq",
      },
      status: "completed",
      userRating: 4,
      favorite: false,
      addedAt: daysAgo(10),
      updatedAt: daysAgo(8),
    },
  ];

  const stats = computeLibraryStats([], library);
  assert(stats.globalScore.value > 0, "dashboard deve expor score global");
  assert(stats.favoriteComics === 1, "dashboard deve contar favoritos");
  assert(stats.topFavorites.length === 1, "dashboard deve listar favoritos");
  assert(stats.coldStartMode === "explore", "2 notas = cold start explore");
  assert(
    stats.insights.some((item) => item.includes("Score global")),
    "insights devem mencionar score global",
  );
}

function runRatingPersistenceShape(): void {
  const ratings: ComicRating[] = [
    {
      comicId: "10",
      rating: 4.5,
      publisher: "DC",
      publisherId: "dc",
      genres: ["Fantasia"],
      type: "hq",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ];

  const library: LibraryItem[] = [
    {
      comic: {
        id: "10",
        title: "Atualizado",
        description: "",
        coverUrl: "",
        publisher: "DC Comics",
        publisherId: "dc",
        genres: ["Fantasia", "Aventura"],
        type: "hq",
      },
      status: "completed",
      userRating: 5,
      favorite: true,
      addedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
  ];

  const merged = mergeTasteSignals(ratings, library);
  const ten = merged.find((item) => item.comicId === "10");
  assert(ten !== undefined, "sinal deve existir");
  assert(ten.rating === 5, "nota da biblioteca prevalece");
  assert(ten.favorite === true, "favorite deve vir da biblioteca");
  assert(ten.ratedAt === "2026-01-02T00:00:00.000Z", "ratedAt deve vir da biblioteca");
}

function run(): void {
  runCoreWeights();
  runColdStartAndGlobalScore();
  runCache();
  runStatsDashboard();
  runRatingPersistenceShape();
  console.log("RecommendationEngine: todos os testes passaram");
}

try {
  run();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`RecommendationEngine: falhou — ${message}`);
  process.exit(1);
}
