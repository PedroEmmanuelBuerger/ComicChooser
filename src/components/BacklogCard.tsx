import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { ComicCoverImage } from "@/components/ComicCoverImage";
import { ComicRatingPicker } from "@/components/ComicRatingPicker";
import { Button } from "@/components/ui/button";
import { listItemVariants } from "@/lib/motion";
import { cn } from "@/lib/utils";
import {
  READING_STATUS_OPTIONS,
  getReadingStatusLabel,
  type BacklogComic,
  type ReadingStatus,
} from "@/types/backlog";
import { getComicTypeLabel } from "@/types/comic-type";
import {
  formatUserRating,
  type UserRating,
} from "@/types/library";

interface BacklogCardProps {
  item: BacklogComic;
  userRating: UserRating | null;
  canRate: boolean;
  busy?: boolean;
  onChangeStatus: (status: ReadingStatus) => void;
  onRemove: () => void;
  onRate: (rating: UserRating) => void;
}

export function BacklogCard({
  item,
  userRating,
  canRate,
  busy = false,
  onChangeStatus,
  onRemove,
  onRate,
}: BacklogCardProps) {
  const reduceMotion = useReducedMotion();
  const [ratingOpen, setRatingOpen] = useState(false);
  const yearLabel =
    item.comic.releaseYear !== undefined
      ? String(item.comic.releaseYear)
      : "—";

  return (
    <motion.article
      layout={!reduceMotion}
      variants={listItemVariants}
      className="flex gap-4 overflow-hidden rounded-xl border border-border/70 bg-card/70 p-3 shadow-[0_16px_40px_-36px_rgba(0,0,0,0.9)]"
    >
      <div className="relative h-[148px] w-[96px] shrink-0 overflow-hidden rounded-lg bg-muted">
        <ComicCoverImage
          coverUrl={item.comic.coverUrl}
          alt={`Capa de ${item.comic.title}`}
          className="h-full w-full object-cover"
          fallbackClassName="h-full px-2 text-xs"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h3 className="truncate font-display text-lg font-semibold text-foreground">
            {item.comic.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
              {getReadingStatusLabel(item.status)}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {item.comic.publisher}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {yearLabel}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {getComicTypeLabel(item.comic.type)}
            </span>
            {item.comic.genres.slice(0, 2).map((genre) => (
              <span
                key={genre}
                className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground"
              >
                {genre}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Sua nota:{" "}
          <span className="font-medium tabular-nums text-foreground">
            {formatUserRating(userRating)}
          </span>
        </p>

        <div className="flex flex-wrap gap-1.5">
          {READING_STATUS_OPTIONS.map((option) => {
            const active = item.status === option.id;

            return (
              <button
                key={option.id}
                type="button"
                disabled={busy || active}
                onClick={() => {
                  onChangeStatus(option.id);
                }}
                className={cn(
                  "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground",
                  busy && "opacity-60",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <AnimatePresence initial={false}>
          {ratingOpen && canRate ? (
            <motion.div
              key="backlog-rating"
              initial={reduceMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              {...(reduceMotion ? {} : { exit: { opacity: 0, height: 0 } })}
              className="overflow-hidden rounded-lg border border-border/70 bg-secondary/30 p-3"
            >
              <p className="mb-2 text-xs text-muted-foreground">Avaliar</p>
              <ComicRatingPicker
                value={userRating}
                size="sm"
                disabled={busy}
                onChange={(rating) => {
                  onRate(rating);
                  setRatingOpen(false);
                }}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="mt-auto flex flex-wrap gap-2">
          {canRate ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setRatingOpen((current) => !current);
              }}
            >
              <Star className="size-3.5" aria-hidden />
              Avaliar
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={onRemove}
          >
            <Trash2 className="size-3.5" aria-hidden />
            Remover
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
