import { motion, useReducedMotion } from "framer-motion";
import { BookCheck, CheckCircle2, ThumbsDown } from "lucide-react";
import { ComicCoverImage } from "@/components/ComicCoverImage";
import { Button } from "@/components/ui/button";
import { listItemVariants } from "@/lib/motion";
import { getComicTypeLabel } from "@/types/comic-type";
import type { HistoryItem } from "@/types/history";

interface HistoryCardProps {
  item: HistoryItem;
  isCompleted: boolean;
  isRejected: boolean;
  markingRead?: boolean;
  markingRejected?: boolean;
  onMarkRead: () => void;
  onReject: () => void;
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function HistoryCard({
  item,
  isCompleted,
  isRejected,
  markingRead = false,
  markingRejected = false,
  onMarkRead,
  onReject,
}: HistoryCardProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.article
      layout={!reduceMotion}
      variants={listItemVariants}
      className="flex gap-4 overflow-hidden rounded-xl border border-border/70 bg-card/70 p-3 shadow-[0_16px_40px_-36px_rgba(0,0,0,0.9)]"
    >
      <div className="relative h-[132px] w-[88px] shrink-0 overflow-hidden rounded-lg bg-muted">
        <ComicCoverImage
          coverUrl={item.coverUrl}
          alt={`Capa de ${item.title}`}
          className="h-full w-full object-cover"
          fallbackClassName="h-full px-2 text-xs"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className="truncate font-display text-lg font-semibold text-foreground">
            {item.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {item.publisher}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {item.genre}
            </span>
            <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] text-secondary-foreground">
              {getComicTypeLabel(item.type)}
            </span>
            {isCompleted ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                <CheckCircle2 className="size-3" aria-hidden />
                Lido
              </span>
            ) : null}
            {isRejected ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-0.5 text-[11px] font-medium text-destructive">
                <ThumbsDown className="size-3" aria-hidden />
                Rejeitado
              </span>
            ) : null}
          </div>
        </div>

        <p className="line-clamp-2 text-sm text-muted-foreground">
          {item.description || "Sem descrição."}
        </p>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Recomendado em {formatDate(item.recommendedAt)}
          </p>

          <div className="flex flex-wrap gap-2">
            {!isCompleted ? (
              <Button
                type="button"
                size="sm"
                disabled={markingRead || markingRejected}
                onClick={onMarkRead}
              >
                <BookCheck className="size-3.5" aria-hidden />
                Marcar como lido
              </Button>
            ) : null}

            {!isRejected ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={markingRead || markingRejected}
                onClick={onReject}
              >
                <ThumbsDown className="size-3.5" aria-hidden />
                Rejeitar
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </motion.article>
  );
}
