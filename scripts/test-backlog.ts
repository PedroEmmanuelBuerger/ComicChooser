import {
  BacklogService,
  backlogToTasteSignals,
  countBacklogByStatus,
  filterBacklogByStatus,
  getBacklogView,
  sortBacklogItems,
} from "../src/services/backlog/backlogService";
import { computeBacklogStats } from "../src/services/backlog/backlogStats";
import {
  findBacklogItem,
  normalizeBacklogComic,
  removeBacklogItem,
  updateBacklogStatus,
  upsertBacklogItem,
} from "../src/services/backlog/backlogStore";
import { RecommendationEngine } from "../src/services/recommendation/RecommendationEngine";
import { computeLibraryStats } from "../src/services/statsService";
import type { BacklogComic } from "../src/types/backlog";
import type { Comic } from "../src/types/comic";
import type { UserRating } from "../src/types/library";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function createComic(
  partial: Partial<Comic> & Pick<Comic, "id" | "title">,
): Comic {
  return {
    id: partial.id,
    title: partial.title,
    description: partial.description ?? "",
    coverUrl: partial.coverUrl ?? "",
    publisher: partial.publisher ?? "Marvel",
    publisherId: partial.publisherId ?? "marvel",
    genres: partial.genres ?? ["Ação"],
    type: partial.type ?? "hq",
    ...(partial.releaseYear !== undefined
      ? { releaseYear: partial.releaseYear }
      : {}),
  };
}

function runStore(): void {
  const comicA = createComic({ id: "a", title: "Alpha", releaseYear: 2001 });
  const comicB = createComic({
    id: "b",
    title: "Beta",
    publisher: "DC",
    publisherId: "dc",
    genres: ["Terror"],
    releaseYear: 2010,
  });

  const first = upsertBacklogItem([], comicA, "wishlist", new Date("2026-01-01"));
  assert(first.added, "primeira inserção deve marcar added");
  assert(first.items.length === 1, "deve ter 1 item");
  assert(first.item.status === "wishlist", "status wishlist");

  const second = upsertBacklogItem(
    first.items,
    comicA,
    "reading",
    new Date("2026-01-02"),
  );
  assert(!second.added, "upsert do mesmo id não deve duplicar");
  assert(second.items.length === 1, "sem duplicação");
  assert(second.item.status === "reading", "status atualizado");
  assert(
    second.item.addedAt === first.item.addedAt,
    "addedAt deve ser preservado",
  );

  const withB = upsertBacklogItem(
    second.items,
    comicB,
    "completed",
    new Date("2026-01-03"),
  );
  assert(withB.items.length === 2, "segundo título no backlog");

  const updated = updateBacklogStatus(
    withB.items,
    "b",
    "abandoned",
    new Date("2026-01-04"),
  );
  assert(
    findBacklogItem(updated, "b")?.status === "abandoned",
    "status abandonado",
  );

  const removed = removeBacklogItem(updated, "a");
  assert(removed.length === 1, "remoção");
  assert(findBacklogItem(removed, "a") === undefined, "a removido");

  const invalid = normalizeBacklogComic({ comic: comicA, status: "nope" });
  assert(invalid === null, "status inválido deve falhar");
}

function runServiceView(): void {
  const items: BacklogComic[] = [
    {
      comic: createComic({
        id: "1",
        title: "Zebra",
        releaseYear: 1999,
        genres: ["Ação"],
      }),
      status: "wishlist",
      addedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "2",
        title: "Alpha",
        releaseYear: 2020,
        genres: ["Drama"],
        publisher: "Image",
        publisherId: "image",
      }),
      status: "reading",
      addedAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "3",
        title: "Middle",
        releaseYear: 2010,
        genres: ["Ação", "Super-heróis"],
      }),
      status: "completed",
      addedAt: "2026-01-15T00:00:00.000Z",
      updatedAt: "2026-03-01T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "4",
        title: "Drop",
        releaseYear: 2005,
        genres: ["Terror"],
        publisher: "Image",
        publisherId: "image",
      }),
      status: "abandoned",
      addedAt: "2026-01-20T00:00:00.000Z",
      updatedAt: "2026-01-25T00:00:00.000Z",
    },
  ];

  const counts = countBacklogByStatus(items);
  assert(counts.total === 4, "total 4");
  assert(counts.wishlist === 1, "wishlist 1");
  assert(counts.reading === 1, "reading 1");
  assert(counts.completed === 1, "completed 1");
  assert(counts.abandoned === 1, "abandoned 1");

  assert(
    filterBacklogByStatus(items, "reading").length === 1,
    "filtro reading",
  );
  assert(filterBacklogByStatus(items, "all").length === 4, "filtro all");

  const byTitle = sortBacklogItems(items, {
    field: "title",
    direction: "asc",
  });
  assert(byTitle[0]?.comic.title === "Alpha", "ordenar título asc");

  const byYear = sortBacklogItems(items, {
    field: "releaseYear",
    direction: "desc",
  });
  assert(byYear[0]?.comic.id === "2", "ordenar ano desc");

  const ratings = new Map<string, UserRating | null>([
    ["1", 2],
    ["2", 5],
    ["3", 4],
    ["4", 1],
  ]);
  const byRating = sortBacklogItems(
    items,
    { field: "userRating", direction: "desc" },
    ratings,
  );
  assert(byRating[0]?.comic.id === "2", "ordenar nota desc");

  const view = getBacklogView(items, {
    statusFilter: "completed",
    sort: { field: "addedAt", direction: "asc" },
    ratingsByComicId: ratings,
  });
  assert(view.length === 1 && view[0]?.comic.id === "3", "view filtrada");

  const stats = computeBacklogStats(items);
  assert(stats.totalBacklog === 4, "stats total");
  assert(stats.completed === 1, "stats completed");
  assert(stats.abandoned === 1, "stats abandoned");
  assert(stats.completionRate === 50, "taxa conclusão 50%");
  assert(
    stats.averageDaysToComplete !== null && stats.averageDaysToComplete > 0,
    "tempo médio até conclusão",
  );
  assert(
    stats.topPublishers[0]?.label === "Marvel" ||
      stats.topPublishers[0]?.label === "Image",
    "editoras do backlog",
  );
  assert(stats.topGenres.length > 0, "gêneros do backlog");

  const libraryStats = computeLibraryStats([], [], items);
  assert(libraryStats.backlog.totalBacklog === 4, "library stats backlog");
  assert(
    libraryStats.backlog.completionRate === 50,
    "library stats completion rate",
  );
}

function runTasteSignalsAndEngine(): void {
  const items: BacklogComic[] = [
    {
      comic: createComic({
        id: "w1",
        title: "Want",
        genres: ["Ação"],
        publisher: "Marvel",
        publisherId: "marvel",
      }),
      status: "wishlist",
      addedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "r1",
        title: "Reading",
        genres: ["Ação", "Super-heróis"],
        publisher: "Marvel",
        publisherId: "marvel",
      }),
      status: "reading",
      addedAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "c1",
        title: "Done",
        genres: ["Drama"],
        publisher: "DC",
        publisherId: "dc",
      }),
      status: "completed",
      addedAt: "2026-01-03T00:00:00.000Z",
      updatedAt: "2026-01-10T00:00:00.000Z",
    },
    {
      comic: createComic({
        id: "x1",
        title: "Drop",
        genres: ["Terror"],
        publisher: "Image",
        publisherId: "image",
      }),
      status: "abandoned",
      addedAt: "2026-01-04T00:00:00.000Z",
      updatedAt: "2026-01-05T00:00:00.000Z",
    },
  ];

  const ratings = new Map<string, UserRating | null>([
    ["c1", 5],
    ["x1", 1],
  ]);
  const signals = backlogToTasteSignals(items, ratings);
  assert(signals.length === 4, "4 sinais de backlog");

  const wishlist = signals.find((item) => item.comicId === "backlog:w1");
  const reading = signals.find((item) => item.comicId === "backlog:r1");
  const completed = signals.find((item) => item.comicId === "backlog:c1");
  const abandoned = signals.find((item) => item.comicId === "backlog:x1");

  assert(wishlist?.rating === 3.7, "wishlist peso");
  assert(reading?.rating === 4.6 && reading.favorite === true, "reading peso");
  assert(completed?.rating === 5, "completed usa nota");
  assert(abandoned?.rating === 1, "abandoned usa nota baixa");

  const engine = new RecommendationEngine();
  const profile = engine.buildTasteProfile(signals);
  const ranked = engine.rankCandidates(
    [
      {
        id: "cand-action",
        title: "Ação Cand",
        publisher: "Marvel",
        publisherId: "marvel",
        genres: ["Ação"],
        type: "hq",
      },
      {
        id: "cand-terror",
        title: "Terror Cand",
        publisher: "Image",
        publisherId: "image",
        genres: ["Terror"],
        type: "hq",
      },
    ],
    profile,
    { includeExploration: false },
  );

  assert(ranked.length === 2, "rank retorna 2");
  assert(
    ranked[0]?.candidate.id === "cand-action",
    "ação deve vencer terror (wishlist/reading vs abandoned)",
  );
}

async function runHookLikeApi(): Promise<void> {
  const comic = createComic({ id: "hook-1", title: "Hook Comic" });
  const created = await BacklogService.upsertBacklogComic({
    comic,
    status: "wishlist",
  });
  assert(created.added, "api upsert added");
  assert(created.item.status === "wishlist", "api status");

  const updated = await BacklogService.setBacklogStatus("hook-1", "reading");
  assert(
    updated.some((item) => item.comic.id === "hook-1" && item.status === "reading"),
    "api update status",
  );

  const view = BacklogService.getBacklogView(updated, {
    statusFilter: "reading",
    sort: { field: "title", direction: "asc" },
  });
  assert(view.length >= 1, "api view");

  const removed = await BacklogService.deleteBacklogItem("hook-1");
  assert(
    !removed.some((item) => item.comic.id === "hook-1"),
    "api remove",
  );
}

async function main(): Promise<void> {
  runStore();
  runServiceView();
  runTasteSignalsAndEngine();
  await runHookLikeApi();
  console.log("test-backlog: ok");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
