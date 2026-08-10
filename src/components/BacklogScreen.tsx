import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { BacklogCard } from "@/components/BacklogCard";
import { Skeleton } from "@/components/ui/skeleton";
import { useBacklogContext } from "@/hooks/useBacklogContext";
import { useLibrary } from "@/hooks/useLibrary";
import { EASE_OUT_EXPO, listVariants } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  READING_STATUS_OPTIONS,
  type BacklogSortField,
  type BacklogStatusFilter,
  type ReadingStatus,
} from "@/types/backlog";
import type { UserRating } from "@/types/library";

const SORT_OPTIONS: readonly {
  id: BacklogSortField;
  label: string;
}[] = [
  { id: "addedAt", label: "Data adicionada" },
  { id: "title", label: "Título" },
  { id: "userRating", label: "Nota" },
  { id: "releaseYear", label: "Ano" },
] as const;

export function BacklogScreen() {
  const reduceMotion = useReducedMotion();
  const backlog = useBacklogContext();
  const { library } = useLibrary();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function withBusy(
    comicId: string,
    action: () => Promise<unknown>,
  ): Promise<void> {
    setBusyId(comicId);

    try {
      await action();
      await library.refresh();
    } finally {
      setBusyId(null);
    }
  }

  function ratingFor(comicId: string): UserRating | null {
    return (
      library.items.find((item) => item.comic.id === comicId)?.userRating ??
      null
    );
  }

  async function rateComic(
    comicId: string,
    status: ReadingStatus,
    rating: UserRating,
  ): Promise<void> {
    await withBusy(comicId, async () => {
      const existing = library.items.find((item) => item.comic.id === comicId);
      const backlogItem = backlog.items.find(
        (item) => item.comic.id === comicId,
      );

      if (!backlogItem) {
        return;
      }

      if (!existing) {
        await library.addComic(
          backlogItem.comic,
          status === "abandoned" ? "rejected" : "completed",
        );
      }

      await library.setUserRating(comicId, rating);
    });
  }

  const filterOptions: readonly {
    id: BacklogStatusFilter;
    label: string;
    count: number;
  }[] = [
    { id: "all", label: "Todos", count: backlog.counts.total },
    ...READING_STATUS_OPTIONS.map((option) => ({
      id: option.id,
      label: option.label,
      count: backlog.counts[option.id],
    })),
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <motion.header
        className="mb-8"
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
      >
        <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
          Leitura
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Backlog
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Organize o que quer ler, o que está lendo, o que concluiu e o que
          abandonou. Conclusões entram na biblioteca automaticamente.
        </p>
      </motion.header>

      <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {READING_STATUS_OPTIONS.map((option) => (
          <div
            key={option.id}
            className="rounded-xl border border-border/70 bg-card/70 p-4"
          >
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {option.label}
            </p>
            <p className="mt-2 font-display text-3xl font-bold tabular-nums">
              {String(backlog.counts[option.id])}
            </p>
          </div>
        ))}
      </section>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {filterOptions.map((option) => {
          const active = backlog.statusFilter === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                backlog.setStatusFilter(option.id);
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border bg-secondary/30 text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label} ({String(option.count)})
            </button>
          );
        })}
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label className="text-sm text-muted-foreground">
          Ordenar
          <select
            className="ml-2 rounded-lg border border-border bg-secondary/40 px-2 py-1.5 text-sm text-foreground outline-none ring-ring focus:ring-2"
            value={backlog.sortField}
            onChange={(event) => {
              backlog.setSortField(event.target.value as BacklogSortField);
            }}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted-foreground">
          Direção
          <select
            className="ml-2 rounded-lg border border-border bg-secondary/40 px-2 py-1.5 text-sm text-foreground outline-none ring-ring focus:ring-2"
            value={backlog.sortDirection}
            onChange={(event) => {
              backlog.setSortDirection(
                event.target.value === "asc" ? "asc" : "desc",
              );
            }}
          >
            <option value="desc">Decrescente</option>
            <option value="asc">Crescente</option>
          </select>
        </label>
      </div>

      {backlog.error ? (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {backlog.error}
        </p>
      ) : null}

      {backlog.loading && backlog.items.length === 0 ? (
        <div className="grid gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : null}

      {!backlog.loading && backlog.filteredItems.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma HQ neste filtro. Adicione títulos pela pesquisa ou pelo
          randomizador.
        </p>
      ) : null}

      {backlog.filteredItems.length > 0 ? (
        <motion.div
          className="grid gap-3"
          variants={listVariants}
          initial={reduceMotion ? false : "hidden"}
          animate="visible"
        >
          {backlog.filteredItems.map((item) => {
            const canRate =
              item.status === "completed" || item.status === "abandoned";

            return (
              <BacklogCard
                key={item.comic.id}
                item={item}
                userRating={ratingFor(item.comic.id)}
                canRate={canRate}
                busy={busyId === item.comic.id}
                onChangeStatus={(status) => {
                  void withBusy(item.comic.id, () =>
                    backlog.setStatus(item.comic.id, status),
                  );
                }}
                onRemove={() => {
                  void withBusy(item.comic.id, () =>
                    backlog.removeComic(item.comic.id),
                  );
                }}
                onRate={(rating) => {
                  void rateComic(item.comic.id, item.status, rating);
                }}
              />
            );
          })}
        </motion.div>
      ) : null}
    </main>
  );
}
