import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LibraryCard } from "@/components/LibraryCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLibrary } from "@/hooks/useLibrary";
import { EASE_OUT_EXPO, listVariants } from "@/lib/motion";
import { getLibraryTabLabel, type LibraryTab } from "@/types/library";

const TABS: LibraryTab[] = ["completed", "favorites", "rejected"];

export function LibraryScreen() {
  const reduceMotion = useReducedMotion();
  const { library } = useLibrary();

  const counts: Record<LibraryTab, number> = {
    completed: library.completedCount,
    favorites: library.favoritesCount,
    rejected: library.rejectedCount,
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <motion.header
        className="mb-8"
        initial={reduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
      >
        <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Coleção
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Biblioteca
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
          Quadrinhos lidos, favoritos e rejeitados — com nota e persistência
          local.
        </p>
      </motion.header>

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const active = library.tab === tab;

          return (
            <Button
              key={tab}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              onClick={() => {
                library.setTab(tab);
              }}
            >
              {getLibraryTabLabel(tab)} ({counts[tab]})
            </Button>
          );
        })}
      </div>

      {library.error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {library.error}
        </p>
      ) : null}

      {library.loading ? (
        <div className="grid gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[180px] w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={library.tab}
            className="grid gap-3"
            variants={listVariants}
            initial={reduceMotion ? false : "hidden"}
            animate="visible"
            {...(reduceMotion ? {} : { exit: { opacity: 0, y: -8 } })}
          >
            {library.filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
                <p className="font-display text-lg font-semibold text-foreground">
                  Nenhum quadrinho em {getLibraryTabLabel(library.tab).toLowerCase()}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Use o Randomizador ou o Histórico para popular sua biblioteca.
                </p>
              </div>
            ) : (
              library.filteredItems.map((item) => (
                <LibraryCard
                  key={item.comic.id}
                  item={item}
                  onRemove={() => {
                    void library.removeItem(item.comic.id);
                  }}
                  onRate={(rating) => {
                    void library.setUserRating(item.comic.id, rating);
                  }}
                  onToggleFavorite={() => {
                    void library.setFavorite(item.comic.id, !item.favorite);
                  }}
                />
              ))
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </main>
  );
}
