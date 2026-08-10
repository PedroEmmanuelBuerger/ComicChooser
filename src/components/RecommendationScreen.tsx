import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { ComicRecommendationCard } from "@/components/ComicRecommendationCard";
import { Button } from "@/components/ui/button";
import { useBacklogContext } from "@/hooks/useBacklogContext";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecommendation } from "@/hooks/useRecommendation";
import { useSettingsContext } from "@/hooks/useSettingsContext";
import { backlogToTasteSignals } from "@/services/backlog/backlogService";
import { libraryItemToTasteSignal } from "@/services/recommendation/RecommendationEngine";
import { EASE_OUT_EXPO } from "@/lib/motion";
import type { ComicTypeOption } from "@/types/comic-type";
import type { GenreSelection } from "@/types/genre";
import { isSurpriseGenre } from "@/types/genre";
import type { UserRating } from "@/types/library";
import type { ComicPublisher } from "@/types/publisher";
import type { RatedTasteSignal } from "@/types/recommendation-engine";

interface RecommendationScreenProps {
  publisher: ComicPublisher;
  comicType: ComicTypeOption;
  selectedGenre: GenreSelection;
  onBack: () => void;
}

export function RecommendationScreen({
  publisher,
  comicType,
  selectedGenre,
  onBack,
}: RecommendationScreenProps) {
  const reduceMotion = useReducedMotion();
  const { history, library } = useLibrary();
  const backlog = useBacklogContext();
  const { settings } = useSettingsContext();
  const [markingRead, setMarkingRead] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [userRating, setUserRating] = useState<UserRating | null>(null);
  const recordedKeyRef = useRef<string | null>(null);

  const completedIds = useMemo(() => {
    const ids = new Set<string>();

    for (const item of library.items) {
      if (item.status === "completed") {
        ids.add(item.comic.id);
      }
    }

    for (const item of backlog.items) {
      if (item.status === "completed") {
        ids.add(item.comic.id);
      }
    }

    return ids;
  }, [library.items, backlog.items]);

  const recentIds = useMemo(() => {
    return new Set(history.items.slice(0, 40).map((item) => item.id));
  }, [history.items]);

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

  const {
    loading,
    error,
    result,
    isSurpriseMode,
    isAllCompleted,
    shuffle,
    retry,
    searchMoreOptions,
    allowCompletedOnce,
  } = useRecommendation({
    publisher,
    comicType,
    selectedGenre,
    excludeReadComics: settings.excludeReadComics,
    completedIds,
    recentIds,
    considerPreferences: settings.considerPreferences,
    tasteSignals,
  });

  const genreName = isSurpriseGenre(selectedGenre)
    ? "Surpresa"
    : selectedGenre.name;

  const isRead = result ? library.isCompleted(result.id) : false;

  useEffect(() => {
    setUserRating(null);
  }, [result?.id]);

  useEffect(() => {
    if (!result || loading) {
      return;
    }

    const key = `${result.type}:${result.id}:${result.title}:${genreName}`;

    if (recordedKeyRef.current === key) {
      return;
    }

    recordedKeyRef.current = key;
    void history.recordRecommendation(result, publisher, genreName);
  }, [result, loading, genreName, history, publisher]);

  const headerTitle =
    loading && !result
      ? "Buscando sua recomendação"
      : result
        ? "Pronto para ler"
        : isAllCompleted
          ? "Tudo já lido"
          : "Não encontramos um título";

  return (
    <section className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="mb-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-primary">
            Randomizador
          </p>
          <motion.h1
            className="font-display text-3xl font-bold"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
          >
            {headerTitle}
          </motion.h1>
          <p className="text-muted-foreground">
            {publisher.name} · {comicType.name} · {genreName}
          </p>
        </div>
        <Button variant="outline" onClick={onBack}>
          Voltar
        </Button>
      </div>

      <ComicRecommendationCard
        recommendation={result}
        publisherName={publisher.name}
        typeName={comicType.name}
        genreName={genreName}
        isSurpriseMode={isSurpriseMode}
        isRead={isRead}
        isAllCompleted={isAllCompleted}
        markingRead={markingRead}
        ratingBusy={ratingBusy}
        userRating={userRating}
        loading={loading}
        error={error}
        onShuffle={() => {
          void shuffle();
        }}
        onRetry={() => {
          void retry();
        }}
        onSearchMore={() => {
          void searchMoreOptions();
        }}
        onAllowCompleted={() => {
          void allowCompletedOnce();
        }}
        onChangeFilters={onBack}
        onMarkRead={() => {
          if (!result || markingRead) {
            return;
          }

          setMarkingRead(true);
          void library
            .addRecommendation({
              recommendation: result,
              publisher,
              genreName,
              status: "completed",
            })
            .finally(() => {
              setMarkingRead(false);
            });
        }}
        onRate={(rating) => {
          if (!result || ratingBusy) {
            return;
          }

          setRatingBusy(true);
          setUserRating(rating);
          void library
            .addRecommendation({
              recommendation: result,
              publisher,
              genreName,
              status: "wishlist",
            })
            .then(() => library.setUserRating(result.id, rating))
            .finally(() => {
              setRatingBusy(false);
            });
        }}
      />
    </section>
  );
}
