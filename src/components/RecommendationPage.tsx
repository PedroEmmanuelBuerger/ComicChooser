import { motion, useReducedMotion } from "framer-motion";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBacklogContext } from "@/hooks/useBacklogContext";
import { useLibrary } from "@/hooks/useLibrary";
import { EASE_OUT_EXPO, listItemVariants, listVariants } from "@/lib/motion";
import { backlogToTasteSignals } from "@/services/backlog/backlogService";
import { PersonalRecommendationService } from "@/services/recommendation/personalRecommendationService";
import { libraryItemToTasteSignal } from "@/services/recommendation/RecommendationEngine";
import type { ScoredRecommendation } from "@/types/preferences";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

export function RecommendationPage() {
  const reduceMotion = useReducedMotion();
  const { library } = useLibrary();
  const backlog = useBacklogContext();
  const [items, setItems] = useState<ScoredRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const fingerprint = useMemo(
    () =>
      tasteSignals
        .map(
          (item) =>
            `${item.comicId}:${String(item.rating)}:${item.favorite ? "1" : "0"}`,
        )
        .join("|"),
    [tasteSignals],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    void PersonalRecommendationService.getPersonalizedRecommendations({
      library: library.items,
      backlog: backlog.items,
      tasteSignals,
      signal: controller.signal,
    })
      .then((next) => {
        if (!controller.signal.aborted) {
          setItems(next);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError("Não foi possível carregar recomendações personalizadas.");
          setItems([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fingerprint, library.items, backlog.items, tasteSignals]);

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <motion.header
        className="mb-8"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
      >
        <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Para você
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Recomendações personalizadas
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Combina favoritos, backlog de leitura, notas recentes, score global e
          cold start. Resultados usam cache local enquanto seu gosto não muda.
        </p>
      </motion.header>

      <div className="mb-4 flex items-center gap-2">
        <Sparkles className="size-4 text-primary" aria-hidden />
        <h2 className="font-display text-xl font-semibold">Sugestões</h2>
        {loading ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            void PersonalRecommendationService.getPersonalizedRecommendations({
              library: library.items,
              backlog: backlog.items,
              tasteSignals,
              bypassCache: true,
            })
              .then(setItems)
              .catch(() => {
                setError("Não foi possível atualizar as recomendações.");
              })
              .finally(() => {
                setLoading(false);
              });
          }}
        >
          Atualizar
        </Button>
      </div>

      {error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="grid gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : null}

      {!loading && items.length === 0 && !error ? (
        <p className="text-sm text-muted-foreground">
          Avalie e favorite algumas HQs para montar recomendações melhores.
        </p>
      ) : null}

      {items.length > 0 ? (
        <motion.div
          className="grid gap-3"
          variants={listVariants}
          initial={reduceMotion ? false : "hidden"}
          animate="visible"
        >
          {items.map((item) => (
            <motion.article
              key={item.id}
              variants={listItemVariants}
              className="flex gap-4 rounded-xl border border-border/70 bg-card/70 p-3"
            >
              <img
                src={item.coverUrl}
                alt=""
                className="size-20 rounded object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold">
                    {item.title}
                  </h3>
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                    {String(item.compatibility)}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.year} · {item.genres.slice(0, 3).join(" · ")}
                </p>
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                  {item.overview || item.reason}
                </p>
                <p className="mt-2 text-xs text-primary">{item.reason}</p>
              </div>
            </motion.article>
          ))}
        </motion.div>
      ) : null}
    </main>
  );
}
