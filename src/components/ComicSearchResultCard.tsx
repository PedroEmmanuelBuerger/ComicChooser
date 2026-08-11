import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookCheck,
  ClipboardList,
  Heart,
  Sparkles,
  Star,
} from "lucide-react";
import { useState } from "react";
import { ComicCoverImage } from "@/components/ComicCoverImage";
import { ComicRatingPicker } from "@/components/ComicRatingPicker";
import { Button } from "@/components/ui/button";
import { listItemVariants } from "@/lib/motion";
import { getComicTypeLabel } from "@/types/comic-type";
import type { SearchComicResult } from "@/types/comic-search";
import {
  formatUserRating,
  type UserRating,
} from "@/types/library";

interface ComicSearchResultCardProps {
  result: SearchComicResult;
  isRead: boolean;
  isFavorite: boolean;
  isInBacklog: boolean;
  userRating: UserRating | null;
  busy?: boolean;
  onMarkRead: () => void;
  onToggleFavorite: () => void;
  onAddToBacklog: () => void;
  onRate: (rating: UserRating) => void;
  onRecommendSimilar: () => void;
}

export function ComicSearchResultCard({
  result,
  isRead,
  isFavorite,
  isInBacklog,
  userRating,
  busy = false,
  onMarkRead,
  onToggleFavorite,
  onAddToBacklog,
  onRate,
  onRecommendSimilar,
}: ComicSearchResultCardProps) {
  const reduceMotion = useReducedMotion();
  const [ratingOpen, setRatingOpen] = useState(false);
  const yearLabel =
    result.releaseYear !== undefined ? String(result.releaseYear) : "—";

  return (
    <motion.article
      layout={!reduceMotion}
      variants={listItemVariants}
      className="flex gap-4 overflow-hidden rounded-xl border border-border/70 bg-card/70 p-3 shadow-[0_16px_40px_-36px_rgba(0,0,0,0.9)]"
    >
      <div className="relative h-[168px] w-[110px] shrink-0 overflow-hidden rounded-lg bg-muted">
        <ComicCoverImage
          coverUrl={result.coverUrl}
          alt={`Capa de ${result.title}`}
          className="h-full w-full object-cover"
          fallbackClassName="h-full px-2 text-xs"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-foreground">
            {result.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {result.publisher}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {yearLabel}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {getComicTypeLabel(result.type)}
            </span>
            {result.genres.slice(0, 3).map((genre) => (
              <span
                key={genre}
                className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground"
              >
                {genre}
              </span>
            ))}
          </div>
        </div>

        <p className="line-clamp-3 text-sm text-muted-foreground">
          {result.description.trim().length > 0
            ? result.description
            : "Sem descrição disponível no GCD."}
        </p>

        <p className="text-xs text-muted-foreground">
          Sua nota:{" "}
          <span className="font-medium tabular-nums text-foreground">
            {formatUserRating(userRating)}
          </span>
        </p>

        <AnimatePresence initial={false}>
          {ratingOpen ? (
            <motion.div
              key="search-rating"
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
          <Button
            type="button"
            size="sm"
            variant={isRead ? "secondary" : "default"}
            disabled={busy || isRead}
            onClick={onMarkRead}
          >
            <BookCheck className="size-3.5" aria-hidden />
            {isRead ? "Lido" : "Marcar como lido"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onToggleFavorite}
          >
            <Heart
              className={`size-3.5 ${isFavorite ? "fill-primary text-primary" : ""}`}
              aria-hidden
            />
            {isFavorite ? "Favorito" : "Favoritar"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={isInBacklog ? "secondary" : "outline"}
            disabled={busy || isInBacklog}
            onClick={onAddToBacklog}
          >
            <ClipboardList className="size-3.5" aria-hidden />
            {isInBacklog ? "No backlog" : "Backlog"}
          </Button>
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={onRecommendSimilar}
          >
            <Sparkles className="size-3.5" aria-hidden />
            Semelhante
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
