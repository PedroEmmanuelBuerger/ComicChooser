import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Heart, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { ComicCoverImage } from "@/components/ComicCoverImage";
import { ComicRatingPicker } from "@/components/ComicRatingPicker";
import { Button } from "@/components/ui/button";
import { listItemVariants } from "@/lib/motion";
import { getComicTypeLabel } from "@/types/comic-type";
import {
  formatUserRating,
  type LibraryItem,
  type UserRating,
} from "@/types/library";

interface LibraryCardProps {
  item: LibraryItem;
  onRemove: () => void;
  onRate: (rating: UserRating) => void;
  onToggleFavorite: () => void;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function LibraryCard({
  item,
  onRemove,
  onRate,
  onToggleFavorite,
}: LibraryCardProps) {
  const reduceMotion = useReducedMotion();
  const [ratingOpen, setRatingOpen] = useState(false);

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
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {item.comic.publisher}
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
            {item.favorite ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                <Heart className="size-3 fill-primary" aria-hidden />
                Favorito
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <p className="flex items-center gap-1 text-foreground">
            <Star className="size-3.5 text-primary" aria-hidden />
            Sua nota:{" "}
            <span className="font-medium tabular-nums">
              {formatUserRating(item.userRating)}
            </span>
          </p>
          <p>Atualizado em {formatDate(item.updatedAt)}</p>
        </div>

        <AnimatePresence initial={false}>
          {ratingOpen ? (
            <motion.div
              key="library-rating"
              initial={reduceMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              {...(reduceMotion ? {} : { exit: { opacity: 0, height: 0 } })}
              className="overflow-hidden rounded-lg border border-border/70 bg-secondary/30 p-3"
            >
              <p className="mb-2 text-xs text-muted-foreground">Editar nota</p>
              <ComicRatingPicker
                value={item.userRating}
                size="sm"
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
            variant={item.favorite ? "secondary" : "default"}
            onClick={onToggleFavorite}
          >
            <Heart
              className={item.favorite ? "size-3.5 fill-current" : "size-3.5"}
              aria-hidden
            />
            {item.favorite ? "Remover dos favoritos" : "Mover para favoritos"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setRatingOpen((open) => !open);
            }}
          >
            <Star className="size-3.5" aria-hidden />
            Editar nota
          </Button>

          <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
            <Trash2 className="size-3.5" aria-hidden />
            Remover
          </Button>
        </div>
      </div>
    </motion.article>
  );
}
