import { motion, useReducedMotion } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ComicSearchResultCard } from "@/components/ComicSearchResultCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBacklogContext } from "@/hooks/useBacklogContext";
import { useComicSearch } from "@/hooks/useComicSearch";
import { useLibrary } from "@/hooks/useLibrary";
import { backlogToTasteSignals } from "@/services/backlog/backlogService";
import { libraryItemToTasteSignal } from "@/services/recommendation/RecommendationEngine";
import { toComic } from "@/services/comicSearchService";
import { EASE_OUT_EXPO, listVariants } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  COMIC_SEARCH_MODES,
  type SearchComicResult,
} from "@/types/comic-search";
import type { RatedTasteSignal } from "@/types/recommendation-engine";
import type { UserRating } from "@/types/library";

export function ComicSearchPage() {
  const reduceMotion = useReducedMotion();
  const { library } = useLibrary();
  const backlog = useBacklogContext();
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const tasteSignals = useMemo(() => {
    const ratingsByComicId = new Map(
      library.items.map((item) => [item.comic.id, item.userRating] as const),
    );
    const librarySignals = library.items
      .map((item) => libraryItemToTasteSignal(item))
      .filter((item): item is RatedTasteSignal => item !== null);

    return [
      ...librarySignals,
      ...backlogToTasteSignals(backlog.items, ratingsByComicId),
    ];
  }, [library.items, backlog.items]);

  const excludeIds = useMemo(() => {
    return new Set([
      ...library.items.map((item) => item.comic.id),
      ...backlog.items.map((item) => item.comic.id),
    ]);
  }, [library.items, backlog.items]);

  const search = useComicSearch({ tasteSignals, excludeIds });

  const modeMeta =
    COMIC_SEARCH_MODES.find((item) => item.id === search.mode) ??
    COMIC_SEARCH_MODES[0];

  async function withBusy(
    comicId: string,
    action: () => Promise<unknown>,
  ): Promise<void> {
    setActionBusyId(comicId);

    try {
      await action();
    } finally {
      setActionBusyId(null);
    }
  }

  async function markRead(result: SearchComicResult): Promise<void> {
    await withBusy(result.id, () =>
      library.addComic(toComic(result), "completed"),
    );
  }

  async function toggleFavorite(result: SearchComicResult): Promise<void> {
    const existing = library.items.find((item) => item.comic.id === result.id);

    await withBusy(result.id, async () => {
      if (existing) {
        await library.setFavorite(result.id, !existing.favorite);
        return;
      }

      await library.addComic(toComic(result), "wishlist", true);
    });
  }

  async function rateComic(
    result: SearchComicResult,
    rating: UserRating,
  ): Promise<void> {
    await withBusy(result.id, async () => {
      const existing = library.items.find((item) => item.comic.id === result.id);

      if (!existing) {
        await library.addComic(toComic(result), "wishlist");
      }

      await library.setUserRating(result.id, rating);
    });
  }

  async function addToBacklog(result: SearchComicResult): Promise<void> {
    await withBusy(result.id, () => backlog.addComic(toComic(result), "wishlist"));
  }

  function libraryState(result: SearchComicResult) {
    const item = library.items.find((entry) => entry.comic.id === result.id);

    return {
      isRead: item?.status === "completed",
      isFavorite: Boolean(item?.favorite),
      isInBacklog: backlog.isInBacklog(result.id),
      userRating: item?.userRating ?? null,
    };
  }

  const showingSimilar = search.similarSeed !== null;

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <motion.header
        className="mb-6"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
      >
        <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Catálogo
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Pesquisar HQs
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Busque por título, personagem, editora ou autor no Grand Comics
          Database. Avalie, favoritize e peça recomendações semelhantes com base
          no seu gosto.
        </p>
      </motion.header>

      <div
        className="mb-4 inline-flex flex-wrap rounded-xl border border-border/80 bg-secondary/40 p-1"
        role="tablist"
        aria-label="Tipo de busca"
      >
        {COMIC_SEARCH_MODES.map((item) => {
          const active = search.mode === item.id;

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                search.setMode(item.id);
                search.clearSimilar();
              }}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:px-4",
                active
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <label className="relative mb-6 block">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          value={search.query}
          onChange={(event) => {
            search.setQuery(event.target.value);
            search.clearSimilar();
          }}
          placeholder={modeMeta?.placeholder ?? "Buscar..."}
          className="w-full rounded-xl border border-border bg-secondary/40 py-3 pr-4 pl-10 text-sm outline-none ring-ring focus:ring-2"
        />
      </label>

      {search.error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {search.error}
        </p>
      ) : null}

      {showingSimilar ? (
        <section className="mb-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold">
                Semelhantes a {search.similarSeed?.title}
              </h2>
              <p className="text-sm text-muted-foreground">
                Ranqueados pelo RecommendationEngine com o seu gosto e o título
                escolhido.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                search.clearSimilar();
              }}
            >
              <X className="size-3.5" aria-hidden />
              Fechar semelhantes
            </Button>
          </div>

          {search.similarLoading ? (
            <div className="grid gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-40 rounded-xl" />
              ))}
            </div>
          ) : search.similar.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Não encontramos semelhantes agora. Tente outro título.
            </p>
          ) : (
            <motion.div
              className="grid gap-3"
              variants={listVariants}
              initial={reduceMotion ? false : "hidden"}
              animate="visible"
            >
              {search.similar.map((result) => {
                const state = libraryState(result);

                return (
                  <ComicSearchResultCard
                    key={`similar-${result.id}`}
                    result={result}
                    isRead={state.isRead}
                    isFavorite={state.isFavorite}
                    isInBacklog={state.isInBacklog}
                    userRating={state.userRating}
                    busy={actionBusyId === result.id}
                    onMarkRead={() => {
                      void markRead(result);
                    }}
                    onToggleFavorite={() => {
                      void toggleFavorite(result);
                    }}
                    onAddToBacklog={() => {
                      void addToBacklog(result);
                    }}
                    onRate={(rating) => {
                      void rateComic(result, rating);
                    }}
                    onRecommendSimilar={() => {
                      void search.recommendSimilar(result);
                    }}
                  />
                );
              })}
            </motion.div>
          )}
        </section>
      ) : null}

      <section>
        <div className="mb-4 flex items-center gap-2">
          <h2 className="font-display text-xl font-semibold">Resultados</h2>
          {search.loading ? (
            <Loader2
              className="size-4 animate-spin text-muted-foreground"
              aria-hidden
            />
          ) : null}
        </div>

        {search.loading && search.results.length === 0 ? (
          <div className="grid gap-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-40 rounded-xl" />
            ))}
          </div>
        ) : null}

        {!search.loading &&
        search.debouncedQuery.trim().length < 2 &&
        !showingSimilar ? (
          <p className="text-sm text-muted-foreground">
            Digite pelo menos 2 caracteres para buscar no GCD.
          </p>
        ) : null}

        {!search.loading &&
        search.debouncedQuery.trim().length >= 2 &&
        search.results.length === 0 &&
        !search.error ? (
          <p className="text-sm text-muted-foreground">
            Nenhum resultado para essa busca.
          </p>
        ) : null}

        {search.results.length > 0 ? (
          <motion.div
            className="grid gap-3"
            variants={listVariants}
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
          >
            {search.results.map((result) => {
              const state = libraryState(result);

              return (
                <ComicSearchResultCard
                  key={result.id}
                  result={result}
                  isRead={state.isRead}
                  isFavorite={state.isFavorite}
                  isInBacklog={state.isInBacklog}
                  userRating={state.userRating}
                  busy={actionBusyId === result.id}
                  onMarkRead={() => {
                    void markRead(result);
                  }}
                  onToggleFavorite={() => {
                    void toggleFavorite(result);
                  }}
                  onAddToBacklog={() => {
                    void addToBacklog(result);
                  }}
                  onRate={(rating) => {
                    void rateComic(result, rating);
                  }}
                  onRecommendSimilar={() => {
                    void search.recommendSimilar(result);
                  }}
                />
              );
            })}
          </motion.div>
        ) : null}
      </section>
    </main>
  );
}
