import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { HistoryCard } from "@/components/HistoryCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { COMIC_PUBLISHERS } from "@/data/publishers";
import { useLibrary } from "@/hooks/useLibrary";
import { EASE_OUT_EXPO, listVariants } from "@/lib/motion";
export function HistoryScreen() {
  const reduceMotion = useReducedMotion();
  const { history, library } = useLibrary();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const publisherOptions = useMemo(() => {
    return COMIC_PUBLISHERS.filter(
      (publisher) =>
        publisher.id === "all" ||
        history.availablePublishers.includes(publisher.id),
    );
  }, [history.availablePublishers]);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <motion.header
        className="mb-8"
        initial={reduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
      >
        <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Biblioteca
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Histórico
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
          Todas as recomendações recebidas, com data e filtros por editora e
          gênero.
        </p>
      </motion.header>

      <div className="mb-4 space-y-3">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Editora
          </p>
          <div className="flex flex-wrap gap-2">
            {publisherOptions.map((publisher) => {
              const active = history.publisherFilter === publisher.id;

              return (
                <Button
                  key={publisher.id}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => {
                    history.setPublisherFilter(publisher.id);
                  }}
                >
                  {publisher.name}
                </Button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Gênero
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={history.genreFilter === "all" ? "default" : "outline"}
              onClick={() => {
                history.setGenreFilter("all");
              }}
            >
              Todos
            </Button>
            {history.availableGenres.map((genre) => {
              const active = history.genreFilter === genre;

              return (
                <Button
                  key={genre}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => {
                    history.setGenreFilter(genre);
                  }}
                >
                  {genre}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {history.error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {history.error}
        </p>
      ) : null}

      {history.loading ? (
        <div className="grid gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[156px] w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={`${history.publisherFilter}:${history.genreFilter}`}
            className="grid gap-3"
            variants={listVariants}
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            {...(reduceMotion ? {} : { exit: { opacity: 0, y: -8 } })}
          >
            {history.filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
                <p className="font-display text-lg font-semibold text-foreground">
                  Nenhuma recomendação neste filtro
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  As recomendações do Randomizador aparecem aqui
                  automaticamente.
                </p>
              </div>
            ) : (
              history.filteredItems.map((item) => {
                const key = `${item.id}:${item.recommendedAt}`;

                return (
                  <HistoryCard
                    key={key}
                    item={item}
                    isCompleted={library.isCompleted(item.id)}
                    isRejected={library.isRejected(item.id)}
                    markingRead={busyKey === `read:${key}`}
                    markingRejected={busyKey === `reject:${key}`}
                    onMarkRead={() => {
                      setBusyKey(`read:${key}`);
                      void library
                        .addHistoryItem(item, "completed")
                        .finally(() => {
                          setBusyKey(null);
                        });
                    }}
                    onReject={() => {
                      setBusyKey(`reject:${key}`);
                      void library
                        .addHistoryItem(item, "rejected")
                        .finally(() => {
                          setBusyKey(null);
                        });
                    }}
                  />
                );
              })
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </main>
  );
}
