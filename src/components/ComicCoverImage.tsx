import { useEffect, useMemo, useState } from "react";
import { getGcdCoverUrlCandidates } from "@/services/gcd";
import { cn } from "@/lib/utils";

interface ComicCoverImageProps {
  coverUrl: string | null | undefined;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackLabel?: string;
}

export function ComicCoverImage({
  coverUrl,
  alt,
  className,
  fallbackClassName,
  fallbackLabel = "Capa indisponível no GCD",
}: ComicCoverImageProps) {
  const candidates = useMemo(
    () => getGcdCoverUrlCandidates(coverUrl),
    [coverUrl],
  );
  const [index, setIndex] = useState(0);
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    setIndex(0);
    setExhausted(false);
  }, [coverUrl]);

  const current = !exhausted ? (candidates[index] ?? null) : null;

  if (!current) {
    return (
      <div
        className={cn(
          "flex h-full min-h-[120px] items-center justify-center px-4 text-center text-sm text-muted-foreground",
          fallbackClassName,
        )}
      >
        {fallbackLabel}
      </div>
    );
  }

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        setIndex((currentIndex) => {
          const nextIndex = currentIndex + 1;

          if (nextIndex < candidates.length) {
            return nextIndex;
          }

          setExhausted(true);
          return currentIndex;
        });
      }}
    />
  );
}
